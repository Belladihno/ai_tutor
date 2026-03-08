import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  InternalServerErrorException,
  Optional,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { NotEnrolledException } from '../exceptions/not-enrolled.exception';
import { AuthenticatedRequest } from '../types/auth.types';
import {
  DEFAULT_COURSE_ID_LOCATIONS,
  findFirstRequestValue,
  getAuthenticatedUserId,
  getRequestValue,
  isAdminUser,
  normalizeIdentifier,
  RequestDataSource,
} from './guard.utils';

export interface EnrollmentGuardOptions {
  allowAdmin?: boolean;
  courseIdKey?: string;
  courseIdSource?: RequestDataSource;
  resource?: string;
  resourceIdKey?: string;
  resourceIdSource?: RequestDataSource;
}

export interface EnrollmentAccessService {
  hasActiveEnrollment(
    userId: string,
    courseId: string,
    request: AuthenticatedRequest,
  ): Promise<boolean>;
  resolveCourseId?(
    resource: string,
    resourceId: string,
    request: AuthenticatedRequest,
  ): Promise<string | number | null>;
}

export const ENROLLMENT_ACCESS_SERVICE = Symbol('ENROLLMENT_ACCESS_SERVICE');
export const ENROLLMENT_GUARD_OPTIONS_KEY = Symbol(
  'ENROLLMENT_GUARD_OPTIONS_KEY',
);
export const RequireEnrollment = (options: EnrollmentGuardOptions = {}) =>
  SetMetadata(ENROLLMENT_GUARD_OPTIONS_KEY, options);

@Injectable()
export class EnrollmentGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Optional()
    @Inject(ENROLLMENT_ACCESS_SERVICE)
    private readonly enrollmentAccessService?: EnrollmentAccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const options =
      this.reflector.getAllAndOverride<EnrollmentGuardOptions>(
        ENROLLMENT_GUARD_OPTIONS_KEY,
        [context.getHandler(), context.getClass()],
      ) ?? {};

    if (!request.user) {
      throw new UnauthorizedException('Authentication required');
    }

    if (options.allowAdmin !== false && isAdminUser(request.user)) {
      return true;
    }

    const authenticatedUserId = getAuthenticatedUserId(request.user);
    if (!authenticatedUserId) {
      throw new UnauthorizedException('Authentication required');
    }

    const courseId = await this.resolveCourseId(request, options);

    if (this.hasEnrollmentContext(request, courseId)) {
      return true;
    }

    if (!courseId) {
      throw new InternalServerErrorException(
        'Enrollment guard could not resolve the target course',
      );
    }

    if (request.user.enrolledCourseIds?.map(String).includes(courseId)) {
      return true;
    }

    if (this.enrollmentAccessService) {
      const isEnrolled = await this.enrollmentAccessService.hasActiveEnrollment(
        authenticatedUserId,
        courseId,
        request,
      );

      if (isEnrolled) {
        return true;
      }
    }

    throw new NotEnrolledException();
  }

  private hasEnrollmentContext(
    request: AuthenticatedRequest,
    courseId: string | null,
  ): boolean {
    if (!request.enrollment?.isActive) {
      return false;
    }

    const requestCourseId = normalizeIdentifier(request.enrollment.courseId);

    return !courseId || !requestCourseId || requestCourseId === courseId;
  }

  private async resolveCourseId(
    request: AuthenticatedRequest,
    options: EnrollmentGuardOptions,
  ): Promise<string | null> {
    if (options.resource) {
      if (!this.enrollmentAccessService?.resolveCourseId) {
        throw new InternalServerErrorException(
          'Enrollment access service cannot resolve resource course identifiers',
        );
      }

      const resourceIdKey = options.resourceIdKey ?? 'id';
      const resourceIdSource = options.resourceIdSource ?? 'params';
      const resourceId = normalizeIdentifier(
        getRequestValue(request, resourceIdSource, resourceIdKey),
      );

      if (!resourceId) {
        throw new InternalServerErrorException(
          'Enrollment guard could not resolve the resource identifier',
        );
      }

      const resolvedCourseId =
        await this.enrollmentAccessService.resolveCourseId(
          options.resource,
          resourceId,
          request,
        );

      return normalizeIdentifier(resolvedCourseId);
    }

    if (options.courseIdKey && options.courseIdSource) {
      return normalizeIdentifier(
        getRequestValue(request, options.courseIdSource, options.courseIdKey),
      );
    }

    return normalizeIdentifier(
      findFirstRequestValue(request, DEFAULT_COURSE_ID_LOCATIONS),
    );
  }
}
