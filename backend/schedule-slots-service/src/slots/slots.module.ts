import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { DatabaseService } from '../database.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { SlotsController } from './slots.controller.js';
import { SlotsGateway } from './slots.gateway.js';
import { SlotsService } from './slots.service.js';

// MODULE: controller (HTTP), gateway (WebSocket), service, database and guards.
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.get<string>('JWT_SECRET') || 'change-me-shared-team-secret' }),
    }),
  ],
  controllers: [SlotsController],
  providers: [DatabaseService, SlotsService, SlotsGateway, JwtAuthGuard, RolesGuard],
})
export class SlotsModule {}
