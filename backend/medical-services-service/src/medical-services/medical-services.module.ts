import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { DatabaseService } from '../database.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { MedicalServicesController } from './medical-services.controller.js';
import { MedicalServicesService } from './medical-services.service.js';

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.get<string>('JWT_SECRET') || 'change-me-shared-team-secret' }),
    }),
  ],
  controllers: [MedicalServicesController],
  providers: [DatabaseService, MedicalServicesService, JwtAuthGuard, RolesGuard],
})
export class MedicalServicesModule {}
