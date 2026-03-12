import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  EnrollmentGuard,
  RequireEnrollment,
} from '../common/guards/enrollment.guard';
import { Roles, RolesGuard } from '../common/guards/roles.guard';
import { UserRole } from '../common/types/user.types';
import type { AuthenticatedUser } from '../common/types/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { CourseContentService } from './course-content.service';
import { CreateCourseContentDto } from './dto/create-course-content.dto';
import { QueryCourseContentDto } from './dto/query-course-content.dto';
import { ReadContentQueryDto } from '../reading-progress/dto/read-content-query.dto';
import { ReadingProgressService } from '../reading-progress/reading-progress.service';

@Controller('api/v1/courses/:courseId/contents')
export class CourseContentController {
  constructor(
    private readonly courseContentService: CourseContentService,
    private readonly readingProgressService: ReadingProgressService,
  ) {}

  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  @Post()
  async create(
    @Param('courseId') courseId: string,
    @Body() dto: CreateCourseContentDto,
  ): Promise<unknown> {
    return this.courseContentService.create(courseId, dto);
  }

  @Get()
  async findAll(
    @Param('courseId') courseId: string,
    @Query() query: QueryCourseContentDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<unknown> {
    return this.courseContentService.findAll(courseId, query, currentUser);
  }

  @Get(':contentId')
  async findOne(
    @Param('courseId') courseId: string,
    @Param('contentId') contentId: string,
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<unknown> {
    return this.courseContentService.findOne(courseId, contentId, currentUser);
  }

  @UseGuards(EnrollmentGuard)
  @RequireEnrollment()
  @Get(':contentId/read')
  async read(
    @Param('courseId') courseId: string,
    @Param('contentId') contentId: string,
    @Query() query: ReadContentQueryDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<unknown> {
    return this.readingProgressService.readContentPage(
      courseId,
      contentId,
      query.page,
      currentUser,
    );
  }
}
