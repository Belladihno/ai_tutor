import type { Request } from 'express';
import type { LearningLevel, UserPlan, UserRole } from './user.types';

export interface AuthenticatedUser {
  id?: string | number;
  sub?: string | number;
  name?: string;
  email?: string;
  role?: UserRole;
  plan?: UserPlan;
  learningLevel?: LearningLevel;
  createdAt?: Date;
  updatedAt?: Date;
  enrolledCourseIds?: Array<string | number>;
}

export interface EnrollmentContext {
  courseId?: string | number;
  isActive?: boolean;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
  enrollment?: EnrollmentContext;
  dailyQuestionCount?: number;
}
