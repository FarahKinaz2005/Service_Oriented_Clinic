import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { WebhookSignatureGuard } from '../common/guards/webhook-signature.guard.js';
import { DatabaseService } from '../database.js';
import { AppointmentsClient } from '../integrations/appointments.client.js';
import { InvoicesClient } from '../integrations/invoices.client.js';
import { NotificationsClient } from '../integrations/notifications.client.js';
import { FakeProviderClient } from '../provider/fake-provider.client.js';
import { WebhooksController } from '../webhooks/webhooks.controller.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';

// MODULE: both controllers, the service, the database, the clients for M2 / invoices / M4,
// the fake payment provider, and the three guards.
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.get<string>('JWT_SECRET') || 'change-me-shared-team-secret' }),
    }),
  ],
  controllers: [PaymentsController, WebhooksController],
  providers: [
    DatabaseService, PaymentsService, AppointmentsClient, InvoicesClient, NotificationsClient, FakeProviderClient,
    JwtAuthGuard, RolesGuard, WebhookSignatureGuard,
  ],
})
export class PaymentsModule {}
