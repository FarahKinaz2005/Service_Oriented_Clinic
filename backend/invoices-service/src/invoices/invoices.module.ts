import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { DatabaseService } from '../database.js';
import { InvoicesController } from './invoices.controller.js';
import { InvoicesService } from './invoices.service.js';

// MODULE: wires the controller, the service, the database and the guards together.
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.get<string>('JWT_SECRET') || 'change-me-shared-team-secret' }),
    }),
  ],
  controllers: [InvoicesController],
  providers: [DatabaseService, InvoicesService, JwtAuthGuard, RolesGuard],
})
export class InvoicesModule {}
