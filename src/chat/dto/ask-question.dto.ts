import { Transform } from 'class-transformer';
import { IsString, MaxLength, MinLength } from 'class-validator';

const normalizeTrimmedString = (value: unknown): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class AskQuestionDto {
  @Transform(({ value }: { value: unknown }) => normalizeTrimmedString(value))
  @IsString()
  @MinLength(3)
  @MaxLength(5000)
  question: string;
}
