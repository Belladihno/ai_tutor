import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EnvironmentVariables } from '../config/config.types';
import { buildTypeOrmModuleOptions } from './typeorm.config';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (
        configService: ConfigService<EnvironmentVariables, true>,
      ) => {
        const appConfig =
          configService.getOrThrow<EnvironmentVariables['app']>('app');
        const databaseConfig =
          configService.getOrThrow<EnvironmentVariables['database']>(
            'database',
          );

        return buildTypeOrmModuleOptions({
          app: appConfig,
          database: databaseConfig,
        });
      },
    }),
  ],
})
export class DatabaseModule {}
