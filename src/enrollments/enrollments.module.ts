import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Course } from '../courses/entities/course.entity';
import { CourseContent } from '../course-content/entities/course-content.entity';
import { ChatSession } from '../chat/entities/chat-session.entity';
import { ReadingProgress } from '../reading-progress/entities/reading-progress.entity';
import { Enrollment } from './entities/enrollment.entity';
import { EnrollmentsController } from './enrollments.controller';
import {
  EnrollmentsService,
  enrollmentAccessServiceProvider,
} from './enrollments.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Enrollment,
      Course,
      CourseContent,
      ChatSession,
      ReadingProgress,
    ]),
  ],
  controllers: [EnrollmentsController],
  providers: [EnrollmentsService, enrollmentAccessServiceProvider],
  exports: [EnrollmentsService, enrollmentAccessServiceProvider],
})
export class EnrollmentsModule {}
