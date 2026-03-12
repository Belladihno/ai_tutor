import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsString,
  IsUrl,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { ContentSourceType } from '../../common/types/content.types';

const normalizeTrimmedString = (value: unknown): unknown =>
  typeof value === 'string' ? value.trim() : value;

const URL_SOURCE_TYPES: ContentSourceType[] = [
  ContentSourceType.URL,
  ContentSourceType.PDF,
];

export class CreateCourseContentDto {
  @Transform(({ value }: { value: unknown }) => normalizeTrimmedString(value))
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  title: string;

  @IsEnum(ContentSourceType)
  sourceType: ContentSourceType;

  @ValidateIf((dto: CreateCourseContentDto) =>
    URL_SOURCE_TYPES.includes(dto.sourceType),
  )
  @Transform(({ value }: { value: unknown }) => normalizeTrimmedString(value))
  @IsUrl({
    require_protocol: true,
    protocols: ['http', 'https'],
  })
  @MaxLength(2048)
  sourceUrl?: string;

  @ValidateIf(
    (dto: CreateCourseContentDto) =>
      dto.sourceType === ContentSourceType.MANUAL,
  )
  @Transform(({ value }: { value: unknown }) => normalizeTrimmedString(value))
  @IsString()
  @MinLength(10)
  @MaxLength(200000)
  body?: string;
}
