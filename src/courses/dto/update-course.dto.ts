import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  MinLength,
} from 'class-validator';
import { CourseCategory } from '../../common/types/course.types';
import { LearningLevel } from '../../common/types/user.types';

const normalizeTrimmedString = (value: unknown): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class UpdateCourseDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => normalizeTrimmedString(value))
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  title?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => normalizeTrimmedString(value))
  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsEnum(CourseCategory)
  category?: CourseCategory;

  @IsOptional()
  @IsEnum(LearningLevel)
  level?: LearningLevel;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsUrl({
    require_protocol: true,
    protocols: ['http', 'https'],
  })
  @MaxLength(2048)
  coverImageUrl?: string | null;
}
