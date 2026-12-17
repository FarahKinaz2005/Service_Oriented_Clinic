import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString,
  Max, MaxLength, Min, ValidateNested,
} from 'class-validator';
import { QUIZ_CATEGORIES, type QuizCategory } from '../quiz.types.js';

export class QuizOptionDto {
  @IsString() @IsNotEmpty() @MaxLength(120)
  label: string;

  @IsIn(QUIZ_CATEGORIES)
  category: QuizCategory;

  @IsInt() @Min(0) @Max(5)
  points: number;
}

// DTO: body of POST /quiz/questions (admin).
export class CreateQuestionDto {
  @IsString() @IsNotEmpty() @MaxLength(200)
  text: string;

  @IsOptional() @IsInt() @Min(1)
  order?: number;

  @IsArray() @ArrayMinSize(2) @ArrayMaxSize(6) @ValidateNested({ each: true }) @Type(() => QuizOptionDto)
  options: QuizOptionDto[];

  @IsOptional() @IsBoolean()
  active?: boolean;
}
