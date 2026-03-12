import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { CourseCategory } from '../../common/types/course.types';
import { LearningLevel } from '../../common/types/user.types';

const transformBoolean = (value: unknown): unknown => {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'string') {
    const normalizedValue = value.trim().toLowerCase();

    if (normalizedValue === 'true') {
      return true;
    }

    if (normalizedValue === 'false') {
      return false;
    }
  }

  return value;
};

export class QueryCoursesDto extends PaginationDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => transformBoolean(value))
  @IsBoolean()
  enrolled?: boolean;

  @IsOptional()
  @IsEnum(LearningLevel)
  level?: LearningLevel;

  @IsOptional()
  @IsEnum(CourseCategory)
  category?: CourseCategory;
}
