import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HealthController } from './health.controller.js';
import { MedicalServicesModule } from './medical-services/medical-services.module.js';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), MedicalServicesModule],
  controllers: [HealthController],
})
export class AppModule {}
