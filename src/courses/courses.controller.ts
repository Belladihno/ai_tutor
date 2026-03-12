import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../common/types/auth.types';
import { RolesGuard } from '../common/guards/roles.guard';
import { UserRole } from '../common/types/user.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { CoursesService } from './courses.service';
import { CreateCourseDto } from './dto/create-course.dto';
import { PublishCourseDto } from './dto/publish-course.dto';
import { QueryCoursesDto } from './dto/query-courses.dto';
import { UpdateCourseDto } from './dto/update-course.dto';
import { Roles } from '../common/guards/roles.guard';

interface SuccessResponse<T> {
  success: true;
  data: T;
  message: string;
  timestamp: string;
}

const success = <T>(data: T, message: string): SuccessResponse<T> => ({
  success: true,
  data,
  message,
  timestamp: new Date().toISOString(),
});

@Controller('api/v1/courses')
export class CoursesController {
  constructor(private readonly coursesService: CoursesService) {}

  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  @Post()
  async create(
    @Body() createCourseDto: CreateCourseDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<SuccessResponse<unknown>> {
    const course = await this.coursesService.create(
      createCourseDto,
      currentUser,
    );

    return success(course, 'Course created successfully');
  }

  @Get()
  async findAll(
    @Query() query: QueryCoursesDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<SuccessResponse<unknown>> {
    const result = await this.coursesService.findAll(query, currentUser);

    return success(result, 'Courses fetched successfully');
  }

  @Get(':id')
  async findOne(
    @Param('id') id: string,
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<SuccessResponse<unknown>> {
    const course = await this.coursesService.findOne(id, currentUser);

    return success(course, 'Course fetched successfully');
  }

  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() updateCourseDto: UpdateCourseDto,
  ): Promise<SuccessResponse<unknown>> {
    const course = await this.coursesService.update(id, updateCourseDto);

    return success(course, 'Course updated successfully');
  }

  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  @Patch(':id/publish')
  async publish(
    @Param('id') id: string,
    @Body() publishCourseDto: PublishCourseDto,
  ): Promise<SuccessResponse<unknown>> {
    const course = await this.coursesService.publish(id, publishCourseDto);
    const message = publishCourseDto.isPublished
      ? 'Course published successfully'
      : 'Course unpublished successfully';

    return success(course, message);
  }

  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  @Delete(':id')
  async remove(
    @Param('id') id: string,
  ): Promise<SuccessResponse<Record<string, never>>> {
    await this.coursesService.remove(id);

    return success({}, 'Course deleted successfully');
  }
}
