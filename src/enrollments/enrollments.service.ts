import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { Course } from '../courses/entities/course.entity';
import { CourseContent } from '../course-content/entities/course-content.entity';
import { CourseNotFoundException } from '../common/exceptions/course-not-found.exception';
import { AlreadyEnrolledException } from '../common/exceptions/already-enrolled.exception';
import { NotEnrolledException } from '../common/exceptions/not-enrolled.exception';
import type {
  AuthenticatedRequest,
  AuthenticatedUser,
} from '../common/types/auth.types';
import { UserRole } from '../common/types/user.types';
import {
  EnrollmentAccessService,
  ENROLLMENT_ACCESS_SERVICE,
} from '../common/guards/enrollment.guard';
import { requireAuthenticatedUserId } from '../common/utils/auth.utils';
import { ChatSession } from '../chat/entities/chat-session.entity';
import { Enrollment } from './entities/enrollment.entity';
import { CreateEnrollmentDto } from './dto/create-enrollment.dto';
import { ReadingProgress } from '../reading-progress/entities/reading-progress.entity';

interface EnrolledCourseResult {
  enrollment: Enrollment;
  course: Course;
}

@Injectable()
export class EnrollmentsService implements EnrollmentAccessService {
  constructor(
    @InjectRepository(Enrollment)
    private readonly enrollmentRepository: Repository<Enrollment>,
    @InjectRepository(Course)
    private readonly courseRepository: Repository<Course>,
    @InjectRepository(CourseContent)
    private readonly courseContentRepository: Repository<CourseContent>,
    @InjectRepository(ChatSession)
    private readonly chatSessionRepository: Repository<ChatSession>,
    private readonly dataSource: DataSource,
  ) {}

  async enroll(
    dto: CreateEnrollmentDto,
    currentUser: AuthenticatedUser,
  ): Promise<Enrollment> {
    const course = await this.getCourseByIdOrThrow(dto.courseId);

    if (!course.isPublished && currentUser.role !== UserRole.ADMIN) {
      throw new CourseNotFoundException();
    }

    const userId = this.getAuthenticatedUserId(currentUser);

    return this.dataSource.transaction(async (manager) => {
      const enrollmentRepo = manager.getRepository(Enrollment);
      const existingEnrollment = await enrollmentRepo.findOne({
        where: {
          userId,
          courseId: course.id,
        },
      });

      if (existingEnrollment) {
        throw new AlreadyEnrolledException();
      }

      const enrollment = enrollmentRepo.create({
        userId,
        courseId: course.id,
        progressPercentage: 0,
      });

      const savedEnrollment = await enrollmentRepo.save(enrollment);

      const firstContent = await manager.getRepository(CourseContent).findOne({
        where: {
          courseId: course.id,
        },
        order: {
          createdAt: 'ASC',
          chunkIndex: 'ASC',
        },
      });

      if (firstContent) {
        const readingProgress = manager.getRepository(ReadingProgress).create({
          userId,
          courseId: course.id,
          contentId: firstContent.id,
          chunkIndex: firstContent.chunkIndex,
          readAt: null,
        });
        await manager.getRepository(ReadingProgress).save(readingProgress);
      }

      return savedEnrollment;
    });
  }

  async getMyEnrollments(
    currentUser: AuthenticatedUser,
  ): Promise<EnrolledCourseResult[]> {
    const userId = this.getAuthenticatedUserId(currentUser);

    const enrollments = await this.enrollmentRepository.find({
      where: {
        userId,
      },
      relations: {
        course: true,
      },
      order: {
        enrolledAt: 'DESC',
      },
    });

    return enrollments.map((enrollment) => ({
      enrollment,
      course: enrollment.course,
    }));
  }

  async unenroll(
    enrollmentId: string,
    currentUser: AuthenticatedUser,
  ): Promise<void> {
    const userId = this.getAuthenticatedUserId(currentUser);

    await this.dataSource.transaction(async (manager) => {
      const enrollmentRepo = manager.getRepository(Enrollment);
      const enrollment = await enrollmentRepo.findOne({
        where: {
          id: enrollmentId,
          userId,
        },
      });

      if (!enrollment) {
        throw new NotEnrolledException();
      }

      await enrollmentRepo.softDelete({ id: enrollment.id });
      await manager.getRepository(ReadingProgress).delete({
        userId: enrollment.userId,
        courseId: enrollment.courseId,
      });
    });
  }

  async hasActiveEnrollment(
    userId: string,
    courseId: string,
  ): Promise<boolean> {
    return this.enrollmentRepository.exist({
      where: {
        userId,
        courseId,
        deletedAt: IsNull(),
      },
    });
  }

  async resolveCourseId(
    resource: string,
    resourceId: string,
    _request: AuthenticatedRequest,
  ): Promise<string | number | null> {
    void _request;
    if (resource === 'course-content') {
      const content = await this.courseContentRepository.findOne({
        where: {
          id: resourceId,
        },
        select: {
          courseId: true,
        },
      });

      return content?.courseId ?? null;
    }

    if (resource === 'chat-session') {
      const session = await this.chatSessionRepository.findOne({
        where: {
          id: resourceId,
        },
        select: {
          courseId: true,
        },
      });

      return session?.courseId ?? null;
    }

    return null;
  }

  private async getCourseByIdOrThrow(id: string): Promise<Course> {
    const course = await this.courseRepository.findOne({
      where: {
        id,
      },
    });

    if (!course) {
      throw new CourseNotFoundException();
    }

    return course;
  }

  private getAuthenticatedUserId(currentUser: AuthenticatedUser): string {
    return requireAuthenticatedUserId(currentUser);
  }
}

export const enrollmentAccessServiceProvider = {
  provide: ENROLLMENT_ACCESS_SERVICE,
  useExisting: EnrollmentsService,
};
