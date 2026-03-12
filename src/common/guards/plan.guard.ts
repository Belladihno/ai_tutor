import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CacheService } from '../../cache/cache.service';
import { DailyLimitExceededException } from '../exceptions/daily-limit-exceeded.exception';
import { AuthenticatedRequest } from '../types/auth.types';
import { UserPlan } from '../types/user.types';
import {
  getAuthenticatedUserId,
  getUserPlan,
  isAdminUser,
} from './guard.utils';

export interface PlanGuardOptions {
  dailyLimit?: number;
}

export const PLAN_GUARD_OPTIONS_KEY = Symbol('PLAN_GUARD_OPTIONS_KEY');
export const CheckDailyQuestionLimit = (options: PlanGuardOptions = {}) =>
  SetMetadata(PLAN_GUARD_OPTIONS_KEY, options);

@Injectable()
export class PlanGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly cacheService: CacheService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const options =
      this.reflector.getAllAndOverride<PlanGuardOptions>(
        PLAN_GUARD_OPTIONS_KEY,
        [context.getHandler(), context.getClass()],
      ) ?? {};

    if (!request.user) {
      throw new UnauthorizedException('Authentication required');
    }

    if (isAdminUser(request.user)) {
      return true;
    }

    const authenticatedUserId = getAuthenticatedUserId(request.user);
    if (!authenticatedUserId) {
      throw new UnauthorizedException('Authentication required');
    }

    if (getUserPlan(request.user) === UserPlan.PRO) {
      return true;
    }

    const dailyLimit = options.dailyLimit ?? 5;
    const questionCount =
      await this.cacheService.getDailyQuestionCount(authenticatedUserId);

    request.dailyQuestionCount = questionCount;

    if (questionCount >= dailyLimit) {
      throw new DailyLimitExceededException();
    }

    return true;
  }
}
