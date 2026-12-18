import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HealthController } from './health.controller.js';
import { InvoicesModule } from './invoices/invoices.module.js';

// MODULE (root): loads .env and the invoices feature module.
@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), InvoicesModule],
  controllers: [HealthController],
})
export class AppModule {}
