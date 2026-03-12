import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { InjectRepository } from '@nestjs/typeorm';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { Repository, DataSource } from 'typeorm';
import { Course } from '../courses/entities/course.entity';
import { CourseNotFoundException } from '../common/exceptions/course-not-found.exception';
import { ContentNotFoundException } from '../common/exceptions/content-not-found.exception';
import { EmbeddingGenerationFailedException } from '../common/exceptions/embedding-generation-failed.exception';
import { ContentSourceType } from '../common/types/content.types';
import { UserRole } from '../common/types/user.types';
import type { AuthenticatedUser } from '../common/types/auth.types';
import { IngestionService } from '../ingestion/ingestion.service';
import { AppLogger } from '../logger/logger.service';
import { CONTENT_ADDED_EVENT } from './course-content.constants';
import type { ContentAddedEvent } from './events/content-added.event';
import {
  chunkText,
  DEFAULT_CHUNK_WORDS,
  normalizeContentText,
} from './course-content.helpers';
import { CourseContent } from './entities/course-content.entity';
import { CreateCourseContentDto } from './dto/create-course-content.dto';
import { QueryCourseContentDto } from './dto/query-course-content.dto';
import { COURSE_UNPUBLISHED_EVENT } from '../courses/courses.constants';
import type { CourseUnpublishedEvent } from '../courses/events/course-unpublished.event';

interface PaginatedCourseContentResult {
  items: CourseContent[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface CreatedCourseContentResult {
  courseId: string;
  title: string;
  sourceType: ContentSourceType;
  sourceUrl: string | null;
  totalChunks: number;
  contentIds: string[];
  embeddingQueued: boolean;
}

@Injectable()
export class CourseContentService {
  constructor(
    @InjectRepository(Course)
    private readonly courseRepository: Repository<Course>,
    @InjectRepository(CourseContent)
    private readonly contentRepository: Repository<CourseContent>,
    private readonly ingestionService: IngestionService,
    private readonly eventEmitter: EventEmitter2,
    private readonly dataSource: DataSource,
    private readonly logger: AppLogger,
  ) {}

  async create(
    courseId: string,
    dto: CreateCourseContentDto,
  ): Promise<CreatedCourseContentResult> {
    const course = await this.getCourseByIdOrThrow(courseId);
    const title = this.sanitizeTitle(dto.title);
    const { body, sourceType, sourceUrl } =
      await this.resolveContentSource(dto);

    const sanitizedBody = this.sanitizeBody(body);
    const chunks = chunkText(sanitizedBody, DEFAULT_CHUNK_WORDS);
    const contentGroupId = randomUUID();

    if (chunks.length === 0) {
      throw new BadRequestException({
        code: 'INVALID_CONTENT_BODY',
        message: 'Content body cannot be empty',
      });
    }

    const savedContents = await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(CourseContent);
      const entities = chunks.map((chunk, index) =>
        repository.create({
          courseId: course.id,
          title,
          body: chunk,
          embedding: null,
          contentGroupId,
          sourceType,
          sourceUrl,
          chunkIndex: index,
          totalChunks: chunks.length,
        }),
      );

      return repository.save(entities);
    });

    const contentIds = savedContents.map((content) => content.id);

    let embeddingQueued = false;

    if (course.isPublished) {
      try {
        await this.eventEmitter.emitAsync(CONTENT_ADDED_EVENT, {
          courseId: course.id,
          courseTitle: course.title,
          contentTitle: title,
          contentIds,
        } satisfies ContentAddedEvent);
        embeddingQueued = true;
      } catch (error) {
        this.logger.error(
          'Failed to emit content added event',
          error instanceof Error ? error.stack : undefined,
          CourseContentService.name,
          {
            courseId: course.id,
          },
        );
      }
    }

    return {
      courseId: course.id,
      title,
      sourceType,
      sourceUrl,
      totalChunks: chunks.length,
      contentIds,
      embeddingQueued,
    };
  }

  async findAll(
    courseId: string,
    query: QueryCourseContentDto,
    currentUser: AuthenticatedUser,
  ): Promise<PaginatedCourseContentResult> {
    const course = await this.getCourseByIdOrThrow(courseId);
    this.assertCourseAccess(course, currentUser);

    const [items, total] = await this.contentRepository.findAndCount({
      where: { courseId: course.id },
      order: { createdAt: 'ASC', chunkIndex: 'ASC' },
      skip: query.offset,
      take: query.limit,
    });

    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    };
  }

  async findOne(
    courseId: string,
    contentId: string,
    currentUser: AuthenticatedUser,
  ): Promise<CourseContent> {
    const course = await this.getCourseByIdOrThrow(courseId);
    this.assertCourseAccess(course, currentUser);

    const content = await this.contentRepository.findOne({
      where: {
        id: contentId,
        courseId: course.id,
      },
    });

    if (!content) {
      throw new ContentNotFoundException();
    }

    return content;
  }

  @OnEvent(COURSE_UNPUBLISHED_EVENT, { async: true })
  async handleCourseUnpublished(event: CourseUnpublishedEvent): Promise<void> {
    try {
      await this.contentRepository.update(
        { courseId: event.courseId },
        { embedding: null },
      );
    } catch (error) {
      this.logger.error(
        'Failed to clear embeddings for unpublished course',
        error instanceof Error ? error.stack : undefined,
        CourseContentService.name,
        {
          courseId: event.courseId,
        },
      );
      throw new EmbeddingGenerationFailedException(
        'Failed to clear embeddings for unpublished course',
      );
    }
  }

  private async getCourseByIdOrThrow(id: string): Promise<Course> {
    const course = await this.courseRepository.findOne({
      where: { id },
    });

    if (!course) {
      throw new CourseNotFoundException();
    }

    return course;
  }

  private assertCourseAccess(
    course: Course,
    currentUser: AuthenticatedUser,
  ): void {
    const isAdmin = currentUser.role === UserRole.ADMIN;

    if (!course.isPublished && !isAdmin) {
      throw new CourseNotFoundException();
    }
  }

  private async resolveContentSource(dto: CreateCourseContentDto): Promise<{
    body: string;
    sourceType: ContentSourceType;
    sourceUrl: string | null;
  }> {
    switch (dto.sourceType) {
      case ContentSourceType.MANUAL: {
        if (!dto.body) {
          throw new BadRequestException({
            code: 'CONTENT_BODY_REQUIRED',
            message: 'Manual content requires a body',
          });
        }

        return {
          body: dto.body,
          sourceType: ContentSourceType.MANUAL,
          sourceUrl: null,
        };
      }
      case ContentSourceType.URL: {
        if (!dto.sourceUrl) {
          throw new BadRequestException({
            code: 'CONTENT_URL_REQUIRED',
            message: 'URL content requires a sourceUrl',
          });
        }

        const body = await this.ingestionService.ingestFromUrl(dto.sourceUrl);

        return {
          body,
          sourceType: ContentSourceType.URL,
          sourceUrl: dto.sourceUrl,
        };
      }
      case ContentSourceType.PDF: {
        if (!dto.sourceUrl) {
          throw new BadRequestException({
            code: 'CONTENT_URL_REQUIRED',
            message: 'PDF content requires a sourceUrl',
          });
        }

        const body = await this.ingestionService.ingestFromPdfUrl(
          dto.sourceUrl,
        );

        return {
          body,
          sourceType: ContentSourceType.PDF,
          sourceUrl: dto.sourceUrl,
        };
      }
      default:
        throw new BadRequestException({
          code: 'INVALID_CONTENT_SOURCE',
          message: 'Unsupported content source type',
        });
    }
  }

  private sanitizeTitle(title: string): string {
    const sanitizedTitle = normalizeContentText(title.replace(/<[^>]*>/g, ''));

    if (!sanitizedTitle) {
      throw new BadRequestException({
        code: 'INVALID_CONTENT_TITLE',
        message: 'Content title cannot be empty',
      });
    }

    return sanitizedTitle;
  }

  private sanitizeBody(body: string): string {
    const sanitizedBody = normalizeContentText(body.replace(/<[^>]*>/g, ''));

    if (!sanitizedBody) {
      throw new BadRequestException({
        code: 'INVALID_CONTENT_BODY',
        message: 'Content body cannot be empty',
      });
    }

    return sanitizedBody;
  }
}
