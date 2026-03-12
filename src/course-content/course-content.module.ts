import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Course } from '../courses/entities/course.entity';
import { IngestionModule } from '../ingestion/ingestion.module';
import { ReadingProgressModule } from '../reading-progress/reading-progress.module';
import { CourseContentController } from './course-content.controller';
import { CourseContentService } from './course-content.service';
import { CourseContent } from './entities/course-content.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Course, CourseContent]),
    IngestionModule,
    ReadingProgressModule,
  ],
  controllers: [CourseContentController],
  providers: [CourseContentService],
  exports: [CourseContentService],
})
export class CourseContentModule {}
