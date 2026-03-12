import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Repository } from 'typeorm';
import { CourseNotFoundException } from '../common/exceptions/course-not-found.exception';
import { AuthenticatedUser } from '../common/types/auth.types';
import { UserRole } from '../common/types/user.types';
import { requireAuthenticatedUserId } from '../common/utils/auth.utils';
import { Enrollment } from '../enrollments/entities/enrollment.entity';
import { Course } from './entities/course.entity';
import { CreateCourseDto } from './dto/create-course.dto';
import { PublishCourseDto } from './dto/publish-course.dto';
import { QueryCoursesDto } from './dto/query-courses.dto';
import { UpdateCourseDto } from './dto/update-course.dto';
import {
  COURSE_PUBLISHED_EVENT,
  COURSE_UNPUBLISHED_EVENT,
} from './courses.constants';
import { CoursePublishedEvent } from './events/course-published.event';
import { CourseUnpublishedEvent } from './events/course-unpublished.event';

interface PaginatedCoursesResult {
  items: Course[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

@Injectable()
export class CoursesService {
  constructor(
    @InjectRepository(Course)
    private readonly courseRepository: Repository<Course>,
    @InjectRepository(Enrollment)
    private readonly enrollmentRepository: Repository<Enrollment>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async create(
    createCourseDto: CreateCourseDto,
    currentUser: AuthenticatedUser,
  ): Promise<Course> {
    const course = this.courseRepository.create({
      title: this.sanitizeText(createCourseDto.title),
      description: this.sanitizeText(createCourseDto.description),
      category: createCourseDto.category,
      level: createCourseDto.level,
      coverImageUrl: createCourseDto.coverImageUrl?.trim() ?? null,
      createdById: requireAuthenticatedUserId(currentUser),
    });

    return this.courseRepository.save(course);
  }

  async findAll(
    query: QueryCoursesDto,
    currentUser: AuthenticatedUser,
  ): Promise<PaginatedCoursesResult> {
    const queryBuilder = this.courseRepository
      .createQueryBuilder('course')
      .where('course.isPublished = :isPublished', {
        isPublished: true,
      });

    if (query.level) {
      queryBuilder.andWhere('course.level = :level', {
        level: query.level,
      });
    }

    if (query.category) {
      queryBuilder.andWhere('course.category = :category', {
        category: query.category,
      });
    }

    if (query.enrolled !== undefined) {
      const userId = requireAuthenticatedUserId(currentUser);
      const enrollmentSubquery = this.enrollmentRepository
        .createQueryBuilder('enrollment')
        .select('enrollment.courseId')
        .where('enrollment.userId = :userId', { userId });

      if (query.enrolled) {
        queryBuilder.andWhere(
          `course.id IN (${enrollmentSubquery.getQuery()})`,
          enrollmentSubquery.getParameters(),
        );
      } else {
        queryBuilder.andWhere(
          `course.id NOT IN (${enrollmentSubquery.getQuery()})`,
          enrollmentSubquery.getParameters(),
        );
      }
    }

    const shouldPersonalize =
      !query.level &&
      !query.category &&
      query.enrolled === undefined &&
      !!currentUser.learningLevel;

    if (shouldPersonalize) {
      queryBuilder
        .orderBy(
          'CASE WHEN course.level = :preferredLevel THEN 0 ELSE 1 END',
          'ASC',
        )
        .setParameter('preferredLevel', currentUser.learningLevel);
    }

    queryBuilder
      .addOrderBy('course.createdAt', 'DESC')
      .skip(query.offset)
      .take(query.limit);

    const [items, total] = await queryBuilder.getManyAndCount();

    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    };
  }

  async findOne(id: string, currentUser: AuthenticatedUser): Promise<Course> {
    const course = await this.courseRepository.findOne({
      where: {
        id,
      },
    });

    if (!course) {
      throw new CourseNotFoundException();
    }

    const isAdmin = currentUser.role === UserRole.ADMIN;
    if (!course.isPublished && !isAdmin) {
      throw new CourseNotFoundException();
    }

    return course;
  }

  async update(id: string, updateCourseDto: UpdateCourseDto): Promise<Course> {
    const course = await this.getCourseByIdOrThrow(id);

    if (updateCourseDto.title !== undefined) {
      course.title = this.sanitizeText(updateCourseDto.title);
    }

    if (updateCourseDto.description !== undefined) {
      course.description = this.sanitizeText(updateCourseDto.description);
    }

    if (updateCourseDto.category !== undefined) {
      course.category = updateCourseDto.category;
    }

    if (updateCourseDto.level !== undefined) {
      course.level = updateCourseDto.level;
    }

    if (updateCourseDto.coverImageUrl !== undefined) {
      const normalizedCoverImageUrl =
        typeof updateCourseDto.coverImageUrl === 'string'
          ? updateCourseDto.coverImageUrl.trim()
          : updateCourseDto.coverImageUrl;

      course.coverImageUrl =
        normalizedCoverImageUrl && normalizedCoverImageUrl.length > 0
          ? normalizedCoverImageUrl
          : null;
    }

    return this.courseRepository.save(course);
  }

  async publish(
    id: string,
    publishCourseDto: PublishCourseDto,
  ): Promise<Course> {
    const course = await this.getCourseByIdOrThrow(id);
    const previousPublishedState = course.isPublished;

    if (course.isPublished === publishCourseDto.isPublished) {
      return course;
    }

    course.isPublished = publishCourseDto.isPublished;
    const savedCourse = await this.courseRepository.save(course);

    try {
      if (publishCourseDto.isPublished) {
        await this.eventEmitter.emitAsync(
          COURSE_PUBLISHED_EVENT,
          this.buildCoursePublishedEvent(savedCourse),
        );
      } else {
        await this.eventEmitter.emitAsync(
          COURSE_UNPUBLISHED_EVENT,
          this.buildCourseUnpublishedEvent(savedCourse),
        );
      }

      return savedCourse;
    } catch (error) {
      savedCourse.isPublished = previousPublishedState;
      await this.courseRepository.save(savedCourse);
      throw error;
    }
  }

  async remove(id: string): Promise<void> {
    const course = await this.getCourseByIdOrThrow(id);

    await this.courseRepository.softDelete({
      id: course.id,
    });

    if (course.isPublished) {
      await this.eventEmitter.emitAsync(
        COURSE_UNPUBLISHED_EVENT,
        this.buildCourseUnpublishedEvent(course),
      );
    }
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

  private buildCoursePublishedEvent(course: Course): CoursePublishedEvent {
    return {
      courseId: course.id,
      title: course.title,
      description: course.description,
      category: course.category,
      level: course.level,
      createdById: course.createdById,
    };
  }

  private buildCourseUnpublishedEvent(course: Course): CourseUnpublishedEvent {
    return {
      courseId: course.id,
    };
  }

  private sanitizeText(value: string): string {
    const sanitizedValue = value
      .replace(/<[^>]*>/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (sanitizedValue.length === 0) {
      throw new BadRequestException({
        code: 'INVALID_COURSE_TEXT',
        message: 'Course text fields cannot be empty',
      });
    }

    return sanitizedValue;
  }
}
