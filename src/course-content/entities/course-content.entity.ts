import { randomUUID } from 'crypto';
import { Exclude } from 'class-transformer';
import {
  BeforeInsert,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { ContentSourceType } from '../../common/types/content.types';
import { Course } from '../../courses/entities/course.entity';

@Entity({ name: 'course_content' })
@Index('IDX_course_content_course_id', ['courseId'])
@Index('IDX_course_content_chunk_index', ['chunkIndex'])
@Index('IDX_course_content_group_id', ['contentGroupId'])
export class CourseContent {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ name: 'course_id', type: 'uuid' })
  courseId: string;

  @ManyToOne(() => Course, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'course_id' })
  course: Course;

  @Column({ name: 'content_group_id', type: 'uuid', nullable: true })
  contentGroupId: string | null;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text' })
  body: string;

  @Exclude()
  @Column({ type: 'vector', nullable: true, length: 768 })
  embedding: string | null;

  @Column({
    name: 'source_type',
    type: 'enum',
    enum: ContentSourceType,
    enumName: 'content_source_type_enum',
  })
  sourceType: ContentSourceType;

  @Column({
    name: 'source_url',
    type: 'varchar',
    length: 2048,
    nullable: true,
  })
  sourceUrl: string | null;

  @Column({ name: 'chunk_index', type: 'int' })
  chunkIndex: number;

  @Column({ name: 'total_chunks', type: 'int' })
  totalChunks: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt: Date | null;

  @BeforeInsert()
  assignId(): void {
    this.id = this.id ?? randomUUID();
  }
}
