import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import type { AuthenticatedUser } from '../common/types/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { CreateEnrollmentDto } from './dto/create-enrollment.dto';
import { EnrollmentsService } from './enrollments.service';

@Controller('api/v1/enrollments')
export class EnrollmentsController {
  constructor(private readonly enrollmentsService: EnrollmentsService) {}

  @Post()
  async enroll(
    @Body() dto: CreateEnrollmentDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<unknown> {
    return this.enrollmentsService.enroll(dto, currentUser);
  }

  @Get('my')
  async getMyEnrollments(
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<unknown> {
    return this.enrollmentsService.getMyEnrollments(currentUser);
  }

  @Delete(':id')
  async unenroll(
    @Param('id') enrollmentId: string,
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<unknown> {
    await this.enrollmentsService.unenroll(enrollmentId, currentUser);
    return { message: 'Unenrolled successfully' };
  }
}
