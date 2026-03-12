import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Not, Repository } from 'typeorm';
import { Course } from '../courses/entities/course.entity';
import { CourseContent } from '../course-content/entities/course-content.entity';
import { Enrollment } from '../enrollments/entities/enrollment.entity';
import { CourseNotFoundException } from '../common/exceptions/course-not-found.exception';
import { ContentNotFoundException } from '../common/exceptions/content-not-found.exception';
import type { AuthenticatedUser } from '../common/types/auth.types';
import { UserRole } from '../common/types/user.types';
import { requireAuthenticatedUserId } from '../common/utils/auth.utils';
import { ReadingProgress } from './entities/reading-progress.entity';

interface ReadContentPageResult {
  content: CourseContent;
  page: number;
  totalPages: number;
  progressPercentage: number | null;
}

@Injectable()
export class ReadingProgressService {
  constructor(
    @InjectRepository(Course)
    private readonly courseRepository: Repository<Course>,
    @InjectRepository(CourseContent)
    private readonly contentRepository: Repository<CourseContent>,
    @InjectRepository(Enrollment)
    private readonly enrollmentRepository: Repository<Enrollment>,
    @InjectRepository(ReadingProgress)
    private readonly readingProgressRepository: Repository<ReadingProgress>,
    private readonly dataSource: DataSource,
  ) {}

  async readContentPage(
    courseId: string,
    contentId: string,
    page: number,
    currentUser: AuthenticatedUser,
  ): Promise<ReadContentPageResult> {
    const pageNumber = Number.isFinite(page) ? page : 1;

    if (pageNumber < 1) {
      throw new BadRequestException({
        code: 'INVALID_PAGE',
        message: 'Page must be at least 1',
      });
    }

    const course = await this.getCourseByIdOrThrow(courseId);

    if (!course.isPublished && currentUser.role !== UserRole.ADMIN) {
      throw new CourseNotFoundException();
    }

    const baseContent = await this.contentRepository.findOne({
      where: {
        id: contentId,
        courseId: course.id,
      },
    });

    if (!baseContent) {
      throw new ContentNotFoundException();
    }

    const pageIndex = pageNumber - 1;

    if (pageIndex < 0 || pageIndex >= baseContent.totalChunks) {
      throw new BadRequestException({
        code: 'INVALID_PAGE',
        message: 'Page is out of range for this content',
      });
    }

    const content = await this.findContentPage(
      course.id,
      baseContent,
      pageIndex,
    );

    if (!content) {
      throw new ContentNotFoundException();
    }

    let progressPercentage: number | null = null;

    if (currentUser.role !== UserRole.ADMIN) {
      const userId = requireAuthenticatedUserId(currentUser);
      progressPercentage = await this.trackProgress(userId, course.id, content);
    }

    return {
      content,
      page: pageNumber,
      totalPages: baseContent.totalChunks,
      progressPercentage,
    };
  }

  private async trackProgress(
    userId: string,
    courseId: string,
    content: CourseContent,
  ): Promise<number> {
    return this.dataSource.transaction(async (manager) => {
      const progressRepo = manager.getRepository(ReadingProgress);
      const enrollmentRepo = manager.getRepository(Enrollment);
      const contentRepo = manager.getRepository(CourseContent);

      await progressRepo
        .createQueryBuilder()
        .insert()
        .into(ReadingProgress)
        .values({
          userId,
          courseId,
          contentId: content.id,
          chunkIndex: content.chunkIndex,
          readAt: new Date(),
        })
        .orIgnore()
        .execute();

      await progressRepo.update(
        {
          userId,
          contentId: content.id,
          readAt: IsNull(),
        },
        { readAt: new Date() },
      );

      const totalChunks = await contentRepo.count({
        where: {
          courseId,
        },
      });

      const readChunks = await progressRepo.count({
        where: {
          userId,
          courseId,
          readAt: Not(IsNull()),
        },
      });

      const percentage =
        totalChunks === 0 ? 0 : (readChunks / totalChunks) * 100;
      const roundedPercentage = Math.min(
        100,
        Math.round(percentage * 100) / 100,
      );

      const enrollment = await enrollmentRepo.findOne({
        where: {
          userId,
          courseId,
          deletedAt: IsNull(),
        },
      });

      if (enrollment) {
        await enrollmentRepo.update(
          { id: enrollment.id },
          { progressPercentage: roundedPercentage },
        );
      }

      return roundedPercentage;
    });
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

  private async findContentPage(
    courseId: string,
    baseContent: CourseContent,
    pageIndex: number,
  ): Promise<CourseContent | null> {
    if (baseContent.contentGroupId) {
      return this.contentRepository.findOne({
        where: {
          courseId,
          contentGroupId: baseContent.contentGroupId,
          chunkIndex: pageIndex,
        },
      });
    }

    const sourceUrlFilter = baseContent.sourceUrl ?? null;

    return this.contentRepository.findOne({
      where: {
        courseId,
        title: baseContent.title,
        sourceType: baseContent.sourceType,
        sourceUrl: sourceUrlFilter ?? IsNull(),
        totalChunks: baseContent.totalChunks,
        chunkIndex: pageIndex,
      },
    });
  }
}
