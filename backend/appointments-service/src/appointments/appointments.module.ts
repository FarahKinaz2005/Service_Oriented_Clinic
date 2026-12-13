import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { DatabaseService } from '../database.js';
import { CatalogClient } from '../integrations/catalog.client.js';
import { EventsClient } from '../integrations/events.client.js';
import { SlotsClient } from '../integrations/slots.client.js';
import { WebhooksController } from '../webhooks/webhooks.controller.js';
import { AppointmentsController } from './appointments.controller.js';
import { AppointmentsService } from './appointments.service.js';

// MODULE: controllers, the service, the database, the clients for M1 / slots / M4, and the guards.
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.get<string>('JWT_SECRET') || 'change-me-shared-team-secret' }),
    }),
  ],
  controllers: [AppointmentsController, WebhooksController],
  providers: [DatabaseService, AppointmentsService, CatalogClient, SlotsClient, EventsClient, JwtAuthGuard, RolesGuard],
})
export class AppointmentsModule {}
