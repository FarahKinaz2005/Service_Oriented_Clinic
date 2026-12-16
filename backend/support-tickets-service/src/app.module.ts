import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database.module.js';
import { FaqModule } from './faq/faq.module.js';
import { HealthController } from './health.controller.js';
import { TicketsModule } from './tickets/tickets.module.js';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), DatabaseModule, TicketsModule, FaqModule],
  controllers: [HealthController],
})
export class AppModule {}
