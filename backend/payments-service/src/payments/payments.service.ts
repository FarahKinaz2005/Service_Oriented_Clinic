import {
  BadRequestException, ConflictException, ForbiddenException, HttpException, Injectable, Logger, NotFoundException,
} from '@nestjs/common';
import { MongoServerError } from 'mongodb';
import type { JwtUser } from '../common/guards/jwt-auth.guard.js';
import { DatabaseService } from '../database.js';
import { AppointmentsClient } from '../integrations/appointments.client.js';
import { InvoicesClient } from '../integrations/invoices.client.js';
import { NotificationsClient } from '../integrations/notifications.client.js';
import { FakeProviderClient } from '../provider/fake-provider.client.js';
import type { ProviderEventDto } from '../webhooks/dto/provider-event.dto.js';
import type { CreateCheckoutDto } from './dto/create-checkout.dto.js';
import type { PayDto } from './dto/pay.dto.js';
import type { Payment, PaymentStatus } from './payment.types.js';

type WebhookEvent = { eventId: string; type: string; paymentId: string; amount: number; result: string; receivedAt: string };

// SERVICE: all the payment logic. The controllers (payments + webhooks) only route.
@Injectable()
export class PaymentsService {
  private readonly logger = new Logger('PaymentsService');

  constructor(
    private readonly db: DatabaseService,
    private readonly appointments: AppointmentsClient,
    private readonly invoices: InvoicesClient,
    private readonly notifications: NotificationsClient,
    private readonly provider: FakeProviderClient,
  ) {}

  private get payments() {
    return this.db.collection<Payment>('payments');
  }

  private get events() {
    return this.db.collection<WebhookEvent>('webhook_events');
  }

  // ---------- 1. Checkout: create (or reuse) the payment for an appointment ----------

  async checkout(dto: CreateCheckoutDto, user: JwtUser): Promise<Payment> {
    // The price comes from M2, never from the browser.
    const a = await this.appointments.getAppointment(dto.appointmentId);
    if (user.role === 'patient' && a.patientId !== Number(user.sub)) {
      throw new ForbiddenException('This is not your appointment');
    }

    const existing = await this.payments.findOne(
      { appointmentId: a.id },
      { sort: { id: -1 }, projection: { _id: 0 } },
    );
    // Already finished: the page shows "paid" + the invoice, or "refunded" + the reason.
    if (existing?.status === 'paid' || existing?.status === 'refunded') return existing;
    if (a.status !== 'pending_payment') {
      throw new ConflictException(`Appointment #${a.id} is ${a.status.replace('_', ' ')}, there is nothing to pay`);
    }
    if (existing) return existing; // same checkout opened again: no duplicate payment

    const id = await this.db.nextId('payments');
    const now = new Date().toISOString();
    const payment: Payment = {
      id,
      paymentId: `pay_${id}`,
      appointmentId: a.id,
      patientId: a.patientId,
      patientName: a.patientName,
      doctorName: a.doctorName,
      serviceName: a.serviceName,
      appointmentDate: a.date,
      appointmentStart: a.start,
      amount: a.price,
      currency: 'EGP',
      status: 'pending',
      attempts: 0,
      cardLast4: null,
      failureReason: null,
      refundReason: null,
      invoiceId: null,
      invoiceNumber: null,
      createdAt: now,
      updatedAt: now,
      paidAt: null,
      refundedAt: null,
    };
    await this.payments.insertOne({ ...payment });
    return payment;
  }

  // ---------- 2. Pay: send the card to the (fake) provider ----------

  async pay(id: number, dto: PayDto, user: JwtUser): Promise<Payment> {
    const p = await this.findOne(id, user);
    if (p.status === 'paid' || p.status === 'refunded') throw new ConflictException(`Payment ${p.paymentId} is already ${p.status}`);

    const [mm, yy] = dto.expiry.split('/').map(Number);
    if (new Date(2000 + yy, mm) <= new Date()) throw new BadRequestException('Card expired');

    // Atomic lock: only ONE pay request at a time per payment (a double click cannot charge twice).
    // The lock expires after 30 s in case the request dies half way.
    const now = new Date();
    const locked = await this.payments.updateOne(
      {
        id, status: { $in: ['pending', 'failed'] },
        $or: [{ processingUntil: null }, { processingUntil: { $exists: false } }, { processingUntil: { $lt: now.toISOString() } }],
      },
      {
        $set: { status: 'pending', failureReason: null, processingUntil: new Date(now.getTime() + 30_000).toISOString(), updatedAt: now.toISOString() },
        $inc: { attempts: 1 },
      },
    );
    if (locked.modifiedCount === 0) throw new ConflictException(`Payment ${p.paymentId} is already being processed`);

    try {
      // The provider answers through our webhook (POST /webhooks/provider), not through this call.
      await this.provider.charge({ ...p, status: 'pending' }, dto.cardNumber);
    } finally {
      await this.payments.updateOne({ id }, { $set: { processingUntil: null } });
    }
    return this.findOneRaw(id); // already updated by the webhook
  }

  // ---------- 3. Webhook: the provider tells us the result ----------

  async handleProviderEvent(event: ProviderEventDto) {
    const p = await this.findOneRaw(Number(event.paymentId.slice(4)));
    if (event.amount !== p.amount) {
      throw new BadRequestException(`Amount ${event.amount} does not match payment ${p.paymentId} (${p.amount})`);
    }

    // A provider may send the same event more than once, even at the same moment.
    // Claim the eventId first: the unique index lets only ONE request through.
    try {
      await this.events.insertOne({
        eventId: event.eventId, type: event.type, paymentId: event.paymentId, amount: event.amount,
        result: 'processing', receivedAt: new Date().toISOString(),
      });
    } catch (err) {
      if (err instanceof MongoServerError && err.code === 11000) return { received: true, duplicate: true };
      throw err;
    }

    let result: string;
    try {
      if (p.status === 'paid' || p.status === 'refunded') {
        result = `ignored: payment already ${p.status}`;
      } else if (event.type === 'payment.failed') {
        await this.payments.updateOne(
          { id: p.id, status: { $in: ['pending', 'failed'] } },
          { $set: { status: 'failed', failureReason: event.failureReason ?? 'Payment failed', cardLast4: event.cardLast4 ?? null, updatedAt: new Date().toISOString() } },
        );
        await this.appointments
          .reportPayment({ appointmentId: p.appointmentId, paymentId: p.paymentId, status: 'failed', amount: p.amount })
          .catch(err => this.logger.warn(`M2 not told about failed ${p.paymentId}: ${(err as Error).message}`));
        result = 'failed';
      } else {
        result = await this.applySuccess(p, event.cardLast4 ?? null);
      }
    } catch (err) {
      // Nothing was applied (e.g. M2 is down): forget the event so the provider's retry is handled.
      await this.events.deleteOne({ eventId: event.eventId });
      throw err;
    }
    await this.events.updateOne({ eventId: event.eventId }, { $set: { result } });

    this.logger.log(`[Webhook] ${event.type} for ${event.paymentId} (${event.amount} EGP) -> ${result}`);
    const updated = await this.findOneRaw(p.id);
    return { received: true, paymentId: updated.paymentId, status: updated.status };
  }

  private async applySuccess(p: Payment, cardLast4: string | null): Promise<string> {
    // INTERNAL WEBHOOK to M2: confirm the appointment.
    try {
      await this.appointments.reportPayment({ appointmentId: p.appointmentId, paymentId: p.paymentId, status: 'paid', amount: p.amount });
    } catch (err) {
      // 409 = the appointment was cancelled before the money arrived: refund it at once.
      if (err instanceof HttpException && err.getStatus() === 409) {
        const now = new Date().toISOString();
        await this.payments.updateOne(
          { id: p.id, status: { $in: ['pending', 'failed'] } },
          { $set: { status: 'refunded', cardLast4, paidAt: now, refundedAt: now, refundReason: 'Appointment was cancelled before the payment arrived', updatedAt: now } },
        );
        await this.appointments
          .reportPayment({ appointmentId: p.appointmentId, paymentId: p.paymentId, status: 'refunded', amount: p.amount })
          .catch(e => this.logger.warn(`M2 not told about refund ${p.paymentId}: ${(e as Error).message}`));
        this.notifications.publish('payment.refunded', await this.findOneRaw(p.id));
        return 'refunded (appointment was cancelled)';
      }
      throw err; // M2 down (503): nothing is saved, so the provider's retry will work later
    }

    // Only pending/failed -> paid: a payment is never marked paid twice.
    const now = new Date().toISOString();
    const done = await this.payments.updateOne(
      { id: p.id, status: { $in: ['pending', 'failed'] } },
      { $set: { status: 'paid', cardLast4, paidAt: now, updatedAt: now } },
    );
    if (done.modifiedCount === 0) return 'ignored: payment already finished';

    // INSIDE M3: create the invoice. If invoices-service is down the payment stays paid;
    // the invoice is created later by POST /payments/:id/invoice.
    await this.createInvoice(p.id);
    this.notifications.publish('payment.succeeded', await this.findOneRaw(p.id));
    return 'paid';
  }

  async createInvoice(id: number): Promise<Payment> {
    const p = await this.findOneRaw(id);
    if (p.status !== 'paid') throw new ConflictException(`Payment ${p.paymentId} is ${p.status}, no invoice`);
    if (p.invoiceId) return p;
    try {
      const invoice = await this.invoices.create(p);
      await this.payments.updateOne({ id }, { $set: { invoiceId: invoice.id, invoiceNumber: invoice.number } });
    } catch (err) {
      this.logger.warn(`invoice for ${p.paymentId} not created yet: ${(err as Error).message}`);
    }
    return this.findOneRaw(id);
  }

  // ---------- 4. Refund (admin) ----------

  async refund(id: number, reason?: string): Promise<Payment> {
    const p = await this.findOneRaw(id);
    if (p.status !== 'paid') throw new ConflictException(`Only paid payments can be refunded (${p.paymentId} is ${p.status})`);

    const done = await this.payments.updateOne(
      { id, status: 'paid' },
      { $set: { status: 'refunded', refundReason: reason ?? 'Refunded by the clinic', refundedAt: new Date().toISOString(), updatedAt: new Date().toISOString() } },
    );
    if (done.modifiedCount === 0) throw new ConflictException(`Payment ${p.paymentId} was refunded already`);
    await this.appointments
      .reportPayment({ appointmentId: p.appointmentId, paymentId: p.paymentId, status: 'refunded', amount: p.amount })
      .catch(err => this.logger.warn(`M2 not told about refund ${p.paymentId}: ${(err as Error).message}`));
    if (p.invoiceId) {
      await this.invoices.markRefunded(p.invoiceId)
        .catch(err => this.logger.warn(`invoice ${p.invoiceId} not marked refunded: ${(err as Error).message}`));
    }
    const updated = await this.findOneRaw(id);
    this.notifications.publish('payment.refunded', updated);
    return updated;
  }

  // ---------- Reads ----------

  list(user: JwtUser, status?: PaymentStatus): Promise<Payment[]> {
    const filter: Partial<Payment> = {};
    if (user.role === 'patient') filter.patientId = Number(user.sub);
    if (status) filter.status = status;
    return this.payments.find(filter, { projection: { _id: 0 } }).sort({ id: -1 }).toArray();
  }

  async findOne(id: number, user: JwtUser): Promise<Payment> {
    const p = await this.findOneRaw(id);
    this.assertCanSee(p, user);
    return p;
  }

  async findByAppointment(appointmentId: number, user: JwtUser): Promise<Payment> {
    const p = await this.payments.findOne({ appointmentId }, { sort: { id: -1 }, projection: { _id: 0 } });
    if (!p) throw new NotFoundException(`No payment for appointment ${appointmentId}`);
    this.assertCanSee(p, user);
    return p;
  }

  async webhookEvents(id: number, user: JwtUser) {
    const p = await this.findOne(id, user);
    return this.events.find({ paymentId: p.paymentId }, { projection: { _id: 0 } }).sort({ receivedAt: 1 }).toArray();
  }

  // ---------- helpers ----------

  private async findOneRaw(id: number): Promise<Payment> {
    const p = await this.payments.findOne({ id }, { projection: { _id: 0 } });
    if (!p) throw new NotFoundException(`Payment ${id} not found`);
    return p;
  }

  private assertCanSee(p: Payment, user: JwtUser) {
    if (user.role === 'admin' || user.role === 'service') return;
    if (user.role === 'patient' && p.patientId === Number(user.sub)) return;
    throw new ForbiddenException('You cannot see this payment');
  }
}
