import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException,
} from '@nestjs/common';
import type { Filter } from 'mongodb';
import type { JwtUser } from '../common/guards/jwt-auth.guard.js';
import { DatabaseService } from '../database.js';
import { CatalogClient } from '../integrations/catalog.client.js';
import { EventsClient } from '../integrations/events.client.js';
import { SlotsClient } from '../integrations/slots.client.js';
import type { PaymentWebhookDto } from '../webhooks/dto/payment-webhook.dto.js';
import type { Appointment, AppointmentStatus } from './appointment.types.js';
import { CreateAppointmentDto } from './dto/create-appointment.dto.js';

@Injectable()
export class AppointmentsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly catalog: CatalogClient,
    private readonly slots: SlotsClient,
    private readonly events: EventsClient,
  ) {}

  private get appointments() {
    return this.db.collection<Appointment>('appointments');
  }

  // ---------- Create (the booking flow) ----------
  //  1. M1: does the doctor offer the service? (price + duration)
  //  2. slots-service: is the slot this doctor's, and in the future?
  //  3. slots-service: book it (atomic; 409 if another patient holds/booked it)
  //  4. save the appointment as "pending_payment"
  //  5. M4: appointment.booked event
  async create(dto: CreateAppointmentDto, user: JwtUser) {
    const offer = await this.catalog.offers(dto.doctorId, dto.serviceId);
    if (!offer.offers || !offer.service) {
      throw new BadRequestException(`Doctor ${dto.doctorId} does not offer service ${dto.serviceId}`);
    }
    if (offer.service.active === false) throw new BadRequestException('This service is no longer offered');

    const slot = await this.slots.get(dto.slotId);
    if (slot.doctorId !== dto.doctorId) throw new BadRequestException('This slot belongs to another doctor');
    if (new Date(slot.startsAt) <= new Date()) throw new BadRequestException('This slot has already started');

    const id = await this.db.nextId('appointments');
    await this.slots.book(slot.id, user.sub, id); // throws 409 if taken

    const now = new Date().toISOString();
    const appointment: Appointment = {
      id,
      patientId: user.sub,
      patientName: user.name ?? `Patient ${user.sub}`,
      doctorId: offer.doctor.id,
      doctorName: offer.doctor.name,
      specialty: offer.doctor.specialty,
      serviceId: offer.service.id,
      serviceName: offer.service.name,
      price: offer.service.price,
      durationMinutes: offer.service.durationMinutes,
      slotId: slot.id,
      date: slot.date,
      start: slot.start,
      end: slot.end,
      startsAt: slot.startsAt,
      notes: dto.notes?.trim() ?? '',
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      paymentId: null,
      createdAt: now,
      updatedAt: now,
    };

    try {
      await this.appointments.insertOne({ ...appointment });
    } catch (err) {
      await this.slots.release(slot.id, id).catch(() => undefined); // don't leave a booked slot with no appointment
      throw err;
    }

    this.events.publish('appointment.booked', appointment);
    return this.findOneRaw(id);
  }

  // ---------- Reads ----------

  // Patients see their own, doctors see theirs, admins see all.
  async list(user: JwtUser, status?: AppointmentStatus, date?: string) {
    const filter: Filter<Appointment> = {};
    if (user.role === 'patient') filter.patientId = user.sub;
    if (user.role === 'doctor') filter.doctorId = user.doctorId ?? -1;
    if (status) filter.status = status;
    if (date) filter.date = date;
    return this.appointments.find(filter, { projection: { _id: 0 } }).sort({ startsAt: -1 }).toArray();
  }

  async findOne(id: number, user: JwtUser) {
    const a = await this.findOneRaw(id);
    this.assertCanSee(a, user);
    return a;
  }

  // For M4 reminders: confirmed appointments starting within the next N hours.
  async upcoming(hours: number) {
    const now = new Date();
    const until = new Date(now.getTime() + hours * 3_600_000);
    return this.appointments
      .find(
        { status: 'confirmed', startsAt: { $gte: now.toISOString(), $lte: until.toISOString() } },
        { projection: { _id: 0 } },
      )
      .sort({ startsAt: 1 })
      .toArray();
  }

  // ---------- Cancel ----------

  async cancel(id: number, user: JwtUser, reason?: string) {
    const a = await this.findOneRaw(id);
    if (user.role === 'patient' && a.patientId !== user.sub) throw new ForbiddenException('Not your appointment');
    if (user.role === 'doctor') throw new ForbiddenException('Doctors cannot cancel appointments');
    if (a.status === 'cancelled') throw new ConflictException('Appointment is already cancelled');
    if (new Date(a.startsAt) <= new Date()) throw new BadRequestException('Past appointments cannot be cancelled');

    await this.appointments.updateOne(
      { id },
      { $set: { status: 'cancelled', updatedAt: new Date().toISOString() } },
    );
    await this.slots.release(a.slotId, a.id).catch(err => console.warn('[appointments-service] release failed:', err.message));

    const updated = await this.findOneRaw(id);
    // If it was paid, M3 sees needsRefund in M4's event / can read the appointment.
    this.events.publish('appointment.cancelled', updated, { reason: reason ?? '', needsRefund: a.paymentStatus === 'paid' });
    return updated;
  }

  // ---------- Webhook from M3 (payments-service) ----------

  async applyPayment(dto: PaymentWebhookDto) {
    const a = await this.findOneRaw(dto.appointmentId);

    if (dto.status === 'paid') {
      if (a.status === 'confirmed' && a.paymentId === dto.paymentId) return { received: true, appointment: a }; // retry: idempotent
      if (a.status === 'cancelled') throw new ConflictException('Appointment was cancelled; refund this payment');
      if (dto.amount !== undefined && dto.amount !== a.price) {
        throw new BadRequestException(`Amount ${dto.amount} does not match the appointment price ${a.price}`);
      }
      await this.appointments.updateOne(
        { id: a.id },
        { $set: { status: 'confirmed', paymentStatus: 'paid', paymentId: dto.paymentId, updatedAt: new Date().toISOString() } },
      );
      const updated = await this.findOneRaw(a.id);
      this.events.publish('appointment.confirmed', updated, { paymentId: dto.paymentId });
      return { received: true, appointment: updated };
    }

    if (dto.status === 'refunded') {
      await this.appointments.updateOne(
        { id: a.id },
        { $set: { paymentStatus: 'refunded', updatedAt: new Date().toISOString() } },
      );
      return { received: true, appointment: await this.findOneRaw(a.id) };
    }

    // failed: the appointment stays pending_payment, the patient can try again.
    return { received: true, appointment: a };
  }

  // ---------- helpers ----------

  private async findOneRaw(id: number) {
    const a = await this.appointments.findOne({ id }, { projection: { _id: 0 } });
    if (!a) throw new NotFoundException(`Appointment ${id} not found`);
    return a;
  }

  private assertCanSee(a: Appointment, user: JwtUser) {
    if (user.role === 'admin' || user.role === 'service') return;
    if (user.role === 'patient' && a.patientId === user.sub) return;
    if (user.role === 'doctor' && a.doctorId === user.doctorId) return;
    throw new ForbiddenException('You cannot see this appointment');
  }
}
