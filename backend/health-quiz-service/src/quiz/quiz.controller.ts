import {
  Body, Controller, Delete, Get, Param, ParseBoolPipe, ParseUUIDPipe, Patch, Post, Query, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { LoggingInterceptor } from '../common/interceptors/logging.interceptor.js';
import { ParseIdPipe } from '../common/pipes/parse-id.pipe.js';
import { CreateQuestionDto } from './dto/create-question.dto.js';
import { SubmitQuizDto } from './dto/submit-quiz.dto.js';
import { UpdateQuestionDto } from './dto/update-question.dto.js';
import { QuizService } from './quiz.service.js';

// CONTROLLER: routes only. All logic lives in QuizService.
@Controller('quiz')
@UseInterceptors(LoggingInterceptor)
export class QuizController {
  constructor(private readonly quiz: QuizService) {}

  // Public reads (the /quiz page is ISR)
  @Get('questions')
  questions(@Query('all', new ParseBoolPipe({ optional: true })) all?: boolean) {
    return this.quiz.questions(all ?? false);
  }

  @Get('questions/:id')
  question(@Param('id', ParseIdPipe) id: number) {
    return this.quiz.question(id);
  }

  // Public: anyone can take the quiz. Scores it and asks M1 for matching services and doctors.
  @Post('submit')
  submit(@Body() dto: SubmitQuizDto) {
    return this.quiz.submit(dto);
  }

  // Public read of one result (the /quiz/result/[id] page is SSR). Built-in ParseUUIDPipe rejects bad ids with 400.
  @Get('results/:id')
  result(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.quiz.result(id);
  }

  // Protected writes (admin manages the questions)
  @Post('questions')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  create(@Body() dto: CreateQuestionDto) {
    return this.quiz.create(dto);
  }

  @Patch('questions/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  update(@Param('id', ParseIdPipe) id: number, @Body() dto: UpdateQuestionDto) {
    return this.quiz.update(id, dto);
  }

  @Delete('questions/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  remove(@Param('id', ParseIdPipe) id: number) {
    return this.quiz.remove(id);
  }
}
