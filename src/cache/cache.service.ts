import { Injectable } from '@nestjs/common';
import { AI_CACHE_KEY_PREFIX } from './cache.constants';
import {
  buildDailyLimitKey,
  getSecondsUntil,
  getStartOfNextUtcDay,
} from './cache.utils';
import { RedisService } from './redis.service';
import { AppLogger } from '../logger/logger.service';

@Injectable()
export class CacheService {
  constructor(
    private readonly redisService: RedisService,
    private readonly logger: AppLogger,
  ) {}

  async get<T>(key: string): Promise<T | null> {
    const value = await this.redisService.getClient().get(key);
    if (!value) {
      return null;
    }

    try {
      return JSON.parse(value) as T;
    } catch (error) {
      this.logger.warn('Failed to parse cached value', CacheService.name, {
        key,
        error: error instanceof Error ? error.message : undefined,
      });
      await this.del(key);
      return null;
    }
  }

  async set(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
    const serializedValue = JSON.stringify(value);

    if (ttlSeconds) {
      await this.redisService
        .getClient()
        .set(key, serializedValue, 'EX', ttlSeconds);
      return;
    }

    await this.redisService.getClient().set(key, serializedValue);
  }

  async del(key: string): Promise<void> {
    await this.redisService.getClient().del(key);
  }

  buildAiCacheKey(courseId: string | number, question: string): string {
    const normalizedQuestion = question
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
    return `${AI_CACHE_KEY_PREFIX}:${courseId}:${normalizedQuestion}`;
  }

  async getCachedAiAnswer<T>(
    courseId: string | number,
    question: string,
  ): Promise<T | null> {
    return this.get<T>(this.buildAiCacheKey(courseId, question));
  }

  async cacheAiAnswer(
    courseId: string | number,
    question: string,
    answer: unknown,
    ttlSeconds = 24 * 60 * 60,
  ): Promise<void> {
    await this.set(
      this.buildAiCacheKey(courseId, question),
      answer,
      ttlSeconds,
    );
  }

  async getDailyQuestionCount(userId: string | number): Promise<number> {
    const value = await this.redisService
      .getClient()
      .get(buildDailyLimitKey(userId));
    return Number.parseInt(value ?? '0', 10);
  }

  async incrementDailyQuestionCount(userId: string | number): Promise<number> {
    const key = buildDailyLimitKey(userId);
    const client = this.redisService.getClient();
    const count = await client.incr(key);

    if (count === 1) {
      await client.expire(key, getSecondsUntil(getStartOfNextUtcDay()));
    }

    return count;
  }

  async resetDailyQuestionCount(userId: string | number): Promise<void> {
    await this.del(buildDailyLimitKey(userId));
  }
}
