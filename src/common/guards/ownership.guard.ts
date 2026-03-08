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
import { UnauthorisedOwnershipException } from '../exceptions/unauthorised-ownership.exception';
import { AuthenticatedRequest } from '../types/auth.types';
import {
  DEFAULT_OWNER_ID_LOCATIONS,
  findFirstRequestValue,
  getAuthenticatedUserId,
  getRequestValue,
  isAdminUser,
  normalizeIdentifier,
  RequestDataSource,
} from './guard.utils';

export interface OwnershipGuardOptions {
  allowAdmin?: boolean;
  ownerIdKey?: string;
  ownerIdSource?: RequestDataSource;
  resource?: string;
  resourceIdKey?: string;
  resourceIdSource?: RequestDataSource;
}

export interface OwnershipResolver {
  resolveOwnerId(
    resource: string,
    resourceId: string,
    request: AuthenticatedRequest,
  ): Promise<string | number | null>;
}

export const OWNERSHIP_RESOLVER = Symbol('OWNERSHIP_RESOLVER');
export const OWNERSHIP_GUARD_OPTIONS_KEY = Symbol(
  'OWNERSHIP_GUARD_OPTIONS_KEY',
);
export const CheckOwnership = (options: OwnershipGuardOptions = {}) =>
  SetMetadata(OWNERSHIP_GUARD_OPTIONS_KEY, options);

@Injectable()
export class OwnershipGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Optional()
    @Inject(OWNERSHIP_RESOLVER)
    private readonly ownershipResolver?: OwnershipResolver,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const options =
      this.reflector.getAllAndOverride<OwnershipGuardOptions>(
        OWNERSHIP_GUARD_OPTIONS_KEY,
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

    const targetOwnerId = options.resource
      ? await this.resolveOwnerIdFromResource(request, options)
      : this.resolveDirectOwnerId(request, options);

    if (!targetOwnerId) {
      throw new InternalServerErrorException(
        'Ownership guard could not resolve the target owner',
      );
    }

    if (targetOwnerId !== authenticatedUserId) {
      throw new UnauthorisedOwnershipException();
    }

    return true;
  }

  private resolveDirectOwnerId(
    request: AuthenticatedRequest,
    options: OwnershipGuardOptions,
  ): string | null {
    if (options.ownerIdKey && options.ownerIdSource) {
      return normalizeIdentifier(
        getRequestValue(request, options.ownerIdSource, options.ownerIdKey),
      );
    }

    return normalizeIdentifier(
      findFirstRequestValue(request, DEFAULT_OWNER_ID_LOCATIONS),
    );
  }

  private async resolveOwnerIdFromResource(
    request: AuthenticatedRequest,
    options: OwnershipGuardOptions,
  ): Promise<string | null> {
    if (!options.resource) {
      return null;
    }

    if (!this.ownershipResolver) {
      throw new InternalServerErrorException(
        'Ownership resolver is not configured',
      );
    }

    const resourceIdKey = options.resourceIdKey ?? 'id';
    const resourceIdSource = options.resourceIdSource ?? 'params';
    const resourceId = normalizeIdentifier(
      getRequestValue(request, resourceIdSource, resourceIdKey),
    );

    if (!resourceId) {
      throw new InternalServerErrorException(
        'Ownership guard could not resolve the resource identifier',
      );
    }

    const ownerId = await this.ownershipResolver.resolveOwnerId(
      options.resource,
      resourceId,
      request,
    );

    return normalizeIdentifier(ownerId);
  }
}
