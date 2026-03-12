import { LearningLevel } from '../../common/types/user.types';
import { CourseCategory } from '../../common/types/course.types';

export interface CoursePublishedEvent {
  courseId: string;
  title: string;
  description: string;
  category: CourseCategory;
  level: LearningLevel;
  createdById: string;
}
