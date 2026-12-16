import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { DatabaseService } from '../database.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { CatalogClient } from './catalog.client.js';
import { QuizController } from './quiz.controller.js';
import { QuizService } from './quiz.service.js';

// MODULE: wires the controller, services, database and guards together.
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.get<string>('JWT_SECRET') || 'change-me-shared-team-secret' }),
    }),
  ],
  controllers: [QuizController],
  providers: [DatabaseService, QuizService, CatalogClient, JwtAuthGuard, RolesGuard],
})
export class QuizModule {}
