import { randomUUID } from 'crypto';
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
  UpdateDateColumn,
} from 'typeorm';
import { CourseCategory } from '../../common/types/course.types';
import { LearningLevel } from '../../common/types/user.types';
import { User } from '../../users/entities/user.entity';

@Entity({ name: 'courses' })
@Index('IDX_courses_category', ['category'])
@Index('IDX_courses_level', ['level'])
@Index('IDX_courses_is_published', ['isPublished'])
@Index('IDX_courses_created_by_id', ['createdById'])
export class Course {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({
    type: 'enum',
    enum: CourseCategory,
    enumName: 'course_category_enum',
  })
  category: CourseCategory;

  @Column({
    type: 'enum',
    enum: LearningLevel,
    enumName: 'learning_level_enum',
  })
  level: LearningLevel;

  @Column({
    name: 'cover_image_url',
    type: 'varchar',
    length: 2048,
    nullable: true,
  })
  coverImageUrl: string | null;

  @Column({ name: 'is_published', type: 'boolean', default: false })
  isPublished: boolean;

  @Column({ name: 'created_by_id', type: 'uuid' })
  createdById: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt: Date | null;

  @BeforeInsert()
  assignId(): void {
    this.id = this.id ?? randomUUID();
  }
}
