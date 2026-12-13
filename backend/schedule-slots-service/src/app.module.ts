import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HealthController } from './health.controller.js';
import { SlotsModule } from './slots/slots.module.js';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), SlotsModule],
  controllers: [HealthController],
})
export class AppModule {}
