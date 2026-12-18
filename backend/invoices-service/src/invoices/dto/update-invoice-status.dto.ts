import { IsIn } from 'class-validator';
import { INVOICE_STATUSES, type InvoiceStatus } from '../invoice.types.js';

// DTO: payments-service marks an invoice as refunded after a refund.
export class UpdateInvoiceStatusDto {
  @IsIn(INVOICE_STATUSES)
  status: InvoiceStatus;
}
