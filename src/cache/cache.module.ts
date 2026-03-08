import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { EnvironmentVariables } from '../config/config.types';
import { CacheService } from './cache.service';
import { REDIS_CLIENT } from './cache.constants';
import { RedisService } from './redis.service';

@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [ConfigService],
      useFactory: (
        configService: ConfigService<EnvironmentVariables, true>,
      ) => {
        const redisConfig =
          configService.getOrThrow<EnvironmentVariables['redis']>('redis');

        return new Redis({
          host: redisConfig.host,
          port: redisConfig.port,
          maxRetriesPerRequest: null,
          enableReadyCheck: true,
          lazyConnect: false,
        });
      },
    },
    RedisService,
    CacheService,
  ],
  exports: [REDIS_CLIENT, RedisService, CacheService],
})
export class CacheModule {}
