import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { EnvironmentVariables } from '../config/config.types';
import {
  CLEAR_EMBEDDINGS_QUEUE,
  EMBED_CONTENT_QUEUE,
  SEND_EMAIL_QUEUE,
  SEND_NOTIFICATIONS_QUEUE,
} from './jobs.constants';

@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (
        configService: ConfigService<EnvironmentVariables, true>,
      ) => {
        const redisConfig =
          configService.getOrThrow<EnvironmentVariables['redis']>('redis');

        return {
          connection: {
            host: redisConfig.host,
            port: redisConfig.port,
            maxRetriesPerRequest: null,
          },
          defaultJobOptions: {
            attempts: 3,
            removeOnComplete: 100,
            removeOnFail: 100,
            backoff: {
              type: 'exponential',
              delay: 1000,
            },
          },
        };
      },
    }),
    BullModule.registerQueue(
      { name: EMBED_CONTENT_QUEUE },
      { name: SEND_NOTIFICATIONS_QUEUE },
      { name: SEND_EMAIL_QUEUE },
      { name: CLEAR_EMBEDDINGS_QUEUE },
    ),
  ],
  exports: [BullModule],
})
export class JobsModule {}
