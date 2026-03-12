import { UnauthorizedException } from '@nestjs/common';
import type { AuthenticatedUser } from '../types/auth.types';

const normalizeIdentifier = (value: unknown): string | null => {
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

export const requireAuthenticatedUserId = (
  user?: AuthenticatedUser,
): string => {
  const userId = normalizeIdentifier(user?.sub ?? user?.id);

  if (!userId) {
    throw new UnauthorizedException('Authentication required');
  }

  return userId;
};
