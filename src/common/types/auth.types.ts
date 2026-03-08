import { Request } from 'express';

export enum UserRole {
  ADMIN = 'admin',
  USER = 'user',
}

export enum UserPlan {
  FREE = 'free',
  PRO = 'pro',
}

export interface AuthenticatedUser {
  id?: string | number;
  sub?: string | number;
  role?: UserRole | 'admin' | 'user';
  plan?: UserPlan | 'free' | 'pro';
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
