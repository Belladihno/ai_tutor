import { DAILY_LIMIT_KEY_PREFIX } from './cache.constants';

export const getStartOfNextUtcDay = (): Date => {
  const now = new Date();
  const nextUtcDay = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + 1,
      0,
      0,
      0,
      0,
    ),
  );

  return nextUtcDay;
};

export const getSecondsUntil = (targetDate: Date): number =>
  Math.max(1, Math.ceil((targetDate.getTime() - Date.now()) / 1000));

export const buildDailyLimitKey = (
  userId: string | number,
  date = new Date(),
): string => {
  const day = date.toISOString().slice(0, 10);
  return `${DAILY_LIMIT_KEY_PREFIX}:${userId}:${day}`;
};
