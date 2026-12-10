import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { DatabaseService } from '../database.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { DoctorsController } from './doctors.controller.js';
import { DoctorsService } from './doctors.service.js';

// MODULE: wires the controller, service, database and guards together.
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.get<string>('JWT_SECRET') || 'change-me-shared-team-secret' }),
    }),
  ],
  controllers: [DoctorsController],
  providers: [DatabaseService, DoctorsService, JwtAuthGuard, RolesGuard],
})
export class DoctorsModule {}
