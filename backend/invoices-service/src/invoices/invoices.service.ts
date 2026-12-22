import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database.js';
import type { JwtUser } from '../common/guards/jwt-auth.guard.js';
import type { CreateInvoiceDto } from './dto/create-invoice.dto.js';
import type { Invoice, InvoiceStatus } from './invoice.types.js';

// SERVICE: all the invoice logic. The controller only routes.
@Injectable()
export class InvoicesService {
  constructor(private readonly db: DatabaseService) {}

  private get invoices() {
    return this.db.collection<Invoice>('invoices');
  }

  // Called by payments-service. Idempotent: the same paymentId always returns the same invoice.
  async create(dto: CreateInvoiceDto): Promise<{ created: boolean; invoice: Invoice }> {
    const existing = await this.invoices.findOne({ paymentId: dto.paymentId }, { projection: { _id: 0 } });
    if (existing) return { created: false, invoice: existing };

    const id = await this.db.nextId('invoices');
    const now = new Date();
    const invoice: Invoice = {
      id,
      number: `INV-${now.getFullYear()}-${String(id).padStart(4, '0')}`,
      paymentId: dto.paymentId,
      appointmentId: dto.appointmentId,
      patientId: dto.patientId,
      patientName: dto.patientName,
      doctorName: dto.doctorName,
      serviceName: dto.serviceName,
      appointmentDate: dto.appointmentDate,
      appointmentStart: dto.appointmentStart,
      amount: dto.amount,
      currency: 'EGP',
      cardLast4: dto.cardLast4 ?? '0000',
      status: 'paid',
      issuedAt: now.toISOString(),
      refundedAt: null,
    };
    try {
      await this.invoices.insertOne({ ...invoice });
    } catch (err) {
      // Same payment at the same moment: the unique index on paymentId stopped the 2nd insert. Return the 1st.
      if ((err as { code?: number }).code === 11000) {
        const first = await this.invoices.findOne({ paymentId: dto.paymentId }, { projection: { _id: 0 } });
        if (first) return { created: false, invoice: first };
      }
      throw err;
    }
    return { created: true, invoice };
  }

  // Patients see only their own invoices; admins see all. Newest first.
  list(user: JwtUser, status?: InvoiceStatus): Promise<Invoice[]> {
    const filter: Partial<Invoice> = {};
    if (user.role === 'patient') filter.patientId = Number(user.sub);
    if (status) filter.status = status;
    return this.invoices.find(filter, { projection: { _id: 0 } }).sort({ id: -1 }).toArray();
  }

  async findOne(id: number, user: JwtUser): Promise<Invoice> {
    const invoice = await this.invoices.findOne({ id }, { projection: { _id: 0 } });
    if (!invoice) throw new NotFoundException(`Invoice ${id} not found`);
    if (user.role === 'patient' && invoice.patientId !== Number(user.sub)) {
      throw new ForbiddenException('This is not your invoice');
    }
    return invoice;
  }

  async findByPayment(paymentId: string): Promise<Invoice> {
    const invoice = await this.invoices.findOne({ paymentId }, { projection: { _id: 0 } });
    if (!invoice) throw new NotFoundException(`No invoice for payment ${paymentId}`);
    return invoice;
  }

  async updateStatus(id: number, status: InvoiceStatus): Promise<Invoice> {
    const updated = await this.invoices.findOneAndUpdate(
      { id },
      { $set: { status, refundedAt: status === 'refunded' ? new Date().toISOString() : null } },
      { returnDocument: 'after', projection: { _id: 0 } },
    );
    if (!updated) throw new NotFoundException(`Invoice ${id} not found`);
    return updated;
  }
}
