import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { TicketsController } from './tickets.controller.js';
import { TicketsService } from './tickets.service.js';

// MODULE: wires the controller, service and guards together (DatabaseService comes from DatabaseModule).
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.get<string>('JWT_SECRET') || 'change-me-shared-team-secret' }),
    }),
  ],
  controllers: [TicketsController],
  providers: [TicketsService, JwtAuthGuard, RolesGuard],
})
export class TicketsModule {}
