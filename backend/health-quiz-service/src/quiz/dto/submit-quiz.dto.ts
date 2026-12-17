import { Type } from 'class-transformer';
import { ArrayMinSize, ArrayUnique, IsArray, IsInt, Min, ValidateNested } from 'class-validator';

export class AnswerDto {
  @IsInt() @Min(1)
  questionId: number;

  @IsInt() @Min(0)
  optionIndex: number;
}

// DTO: body of POST /quiz/submit. One answer per question.
export class SubmitQuizDto {
  @IsArray() @ArrayMinSize(1) @ArrayUnique((a: AnswerDto) => a.questionId)
  @ValidateNested({ each: true }) @Type(() => AnswerDto)
  answers: AnswerDto[];
}
