import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HealthController } from './health.controller.js';
import { PaymentsModule } from './payments/payments.module.js';

// MODULE (root): loads .env and the payments feature module (which also holds the webhook controller).
@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), PaymentsModule],
  controllers: [HealthController],
})
export class AppModule {}
