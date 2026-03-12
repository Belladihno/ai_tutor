import { AuthenticatedRequest, AuthenticatedUser } from '../types/auth.types';
import { UserPlan, UserRole } from '../types/user.types';

export type RequestDataSource = 'params' | 'body' | 'query';

export interface RequestValueLocation {
  source: RequestDataSource;
  key: string;
}

export const DEFAULT_OWNER_ID_LOCATIONS: RequestValueLocation[] = [
  { source: 'params', key: 'userId' },
  { source: 'params', key: 'id' },
  { source: 'body', key: 'userId' },
  { source: 'query', key: 'userId' },
];

export const DEFAULT_COURSE_ID_LOCATIONS: RequestValueLocation[] = [
  { source: 'params', key: 'courseId' },
  { source: 'params', key: 'id' },
  { source: 'body', key: 'courseId' },
  { source: 'query', key: 'courseId' },
];

export const normalizeIdentifier = (value: unknown): string | null => {
  if (Array.isArray(value)) {
    return normalizeIdentifier(value[0]);
  }

  if (value === undefined || value === null) {
    return null;
  }

  if (
    typeof value !== 'string' &&
    typeof value !== 'number' &&
    typeof value !== 'bigint' &&
    typeof value !== 'boolean'
  ) {
    return null;
  }

  const normalizedValue = `${value}`.trim();
  return normalizedValue.length > 0 ? normalizedValue : null;
};

export const getRequestValue = (
  request: AuthenticatedRequest,
  source: RequestDataSource,
  key: string,
): unknown => {
  const data = request[source] as Record<string, unknown> | undefined;
  return data?.[key];
};

export const findFirstRequestValue = (
  request: AuthenticatedRequest,
  locations: RequestValueLocation[],
): unknown => {
  for (const location of locations) {
    const value = getRequestValue(request, location.source, location.key);
    if (value !== undefined && value !== null && value !== '') {
      return value;
    }
  }

  return undefined;
};

export const getAuthenticatedUserId = (
  user?: AuthenticatedUser,
): string | null => normalizeIdentifier(user?.id ?? user?.sub);

export const getUserRole = (user?: AuthenticatedUser): UserRole | null => {
  switch (user?.role) {
    case UserRole.ADMIN:
      return UserRole.ADMIN;
    case UserRole.USER:
      return UserRole.USER;
    default:
      return null;
  }
};

export const getUserPlan = (user?: AuthenticatedUser): UserPlan | null => {
  switch (user?.plan) {
    case UserPlan.FREE:
      return UserPlan.FREE;
    case UserPlan.PRO:
      return UserPlan.PRO;
    default:
      return null;
  }
};

export const isAdminUser = (user?: AuthenticatedUser): boolean =>
  getUserRole(user) === UserRole.ADMIN;
