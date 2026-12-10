import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HealthController } from './health.controller.js';
import { DoctorsModule } from './doctors/doctors.module.js';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), DoctorsModule],
  controllers: [HealthController],
})
export class AppModule {}
