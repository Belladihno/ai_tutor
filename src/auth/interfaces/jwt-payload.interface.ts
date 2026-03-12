import {
  LearningLevel,
  UserPlan,
  UserRole,
} from '../../common/types/user.types';

export interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
  plan: UserPlan;
  learningLevel: LearningLevel;
}
