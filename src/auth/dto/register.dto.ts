import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsString, MaxLength, MinLength } from 'class-validator';
import { LearningLevel } from '../../common/types/user.types';

const normalizeTrimmedString = (value: unknown): unknown =>
  typeof value === 'string' ? value.trim() : value;

const normalizeEmail = (value: unknown): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

const LEARNING_LEVEL_VALUES = [
  LearningLevel.HIGH_SCHOOL,
  LearningLevel.UNDERGRADUATE,
  LearningLevel.POSTGRADUATE,
  LearningLevel.PROFESSIONAL,
] as const;

export class RegisterDto {
  @Transform(({ value }: { value: unknown }) => normalizeTrimmedString(value))
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @Transform(({ value }: { value: unknown }) => normalizeEmail(value))
  @IsEmail()
  @MaxLength(255)
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;

  @IsIn(LEARNING_LEVEL_VALUES)
  learningLevel: LearningLevel;
}
