import { randomUUID } from 'crypto';
import {
  BeforeInsert,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { Course } from '../../courses/entities/course.entity';
import { CourseContent } from '../../course-content/entities/course-content.entity';
import { User } from '../../users/entities/user.entity';

@Entity({ name: 'reading_progress' })
@Index('IDX_reading_progress_course_id', ['courseId'])
@Index('UQ_reading_progress_user_content', ['userId', 'contentId'], {
  unique: true,
})
export class ReadingProgress {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'course_id', type: 'uuid' })
  courseId: string;

  @ManyToOne(() => Course, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'course_id' })
  course: Course;

  @Column({ name: 'content_id', type: 'uuid' })
  contentId: string;

  @ManyToOne(() => CourseContent, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'content_id' })
  content: CourseContent;

  @Column({ name: 'chunk_index', type: 'int' })
  chunkIndex: number;

  @Column({ name: 'read_at', type: 'timestamptz', nullable: true })
  readAt: Date | null;

  @BeforeInsert()
  assignId(): void {
    this.id = this.id ?? randomUUID();
  }
}
