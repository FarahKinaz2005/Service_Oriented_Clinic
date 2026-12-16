import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HealthController } from './health.controller.js';
import { QuizModule } from './quiz/quiz.module.js';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), QuizModule],
  controllers: [HealthController],
})
export class AppModule {}
