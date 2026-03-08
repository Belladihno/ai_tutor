import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WinstonModule } from 'nest-winston';
import { EnvironmentVariables } from '../config/config.types';
import { buildWinstonOptions } from './logger.config';
import { AppLogger } from './logger.service';

@Global()
@Module({
  imports: [
    WinstonModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (
        configService: ConfigService<EnvironmentVariables, true>,
      ) => {
        const appConfig =
          configService.getOrThrow<EnvironmentVariables['app']>('app');

        return buildWinstonOptions({
          app: appConfig,
        });
      },
    }),
  ],
  providers: [AppLogger],
  exports: [WinstonModule, AppLogger],
})
export class LoggerModule {}
