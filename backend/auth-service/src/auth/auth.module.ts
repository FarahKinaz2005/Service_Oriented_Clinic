import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { DatabaseService } from '../database.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

// MODULE: wires controller, service, database and guards. This is the ONLY service that SIGNS tokens.
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET') || 'change-me-shared-team-secret',
        signOptions: { expiresIn: Number(config.get('JWT_EXPIRES_IN_SECONDS')) || 86400 },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [DatabaseService, AuthService, JwtAuthGuard, RolesGuard],
})
export class AuthModule {}
