import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min, ValidateNested,
} from 'class-validator';
import { QuizOptionDto } from './create-question.dto.js';

// DTO: body of PATCH /quiz/questions/:id. Every field is optional.
export class UpdateQuestionDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(200)
  text?: string;

  @IsOptional() @IsInt() @Min(1)
  order?: number;

  @IsOptional() @IsArray() @ArrayMinSize(2) @ArrayMaxSize(6) @ValidateNested({ each: true }) @Type(() => QuizOptionDto)
  options?: QuizOptionDto[];

  @IsOptional() @IsBoolean()
  active?: boolean;
}
