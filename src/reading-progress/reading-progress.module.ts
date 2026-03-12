import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Course } from '../courses/entities/course.entity';
import { CourseContent } from '../course-content/entities/course-content.entity';
import { Enrollment } from '../enrollments/entities/enrollment.entity';
import { ReadingProgress } from './entities/reading-progress.entity';
import { ReadingProgressService } from './reading-progress.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Course,
      CourseContent,
      Enrollment,
      ReadingProgress,
    ]),
  ],
  providers: [ReadingProgressService],
  exports: [ReadingProgressService],
})
export class ReadingProgressModule {}
