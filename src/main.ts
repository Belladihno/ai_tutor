import {
  ClassSerializerInterceptor,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory, Reflector } from '@nestjs/core';
import compression from 'compression';
import helmet from 'helmet';
import { WINSTON_MODULE_NEST_PROVIDER } from 'nest-winston';
import { AppModule } from './app.module';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { EnvironmentVariables } from './config/config.types';
import { AppLogger } from './logger/logger.service';

export function configureApp(
  app: INestApplication,
): EnvironmentVariables['app'] {
  const configService = app.get(ConfigService<EnvironmentVariables, true>);
  const reflector = app.get(Reflector);
  const logger = app.get(AppLogger);
  const appConfig =
    configService.getOrThrow<EnvironmentVariables['app']>('app');

  app.use(helmet());
  app.use(
    compression({
      threshold: 1024,
    }),
  );
  app.enableCors({
    origin: appConfig.nodeEnv === 'production' ? [appConfig.url] : true,
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.useGlobalInterceptors(
    new ResponseInterceptor(),
    new ClassSerializerInterceptor(reflector),
  );
  app.useGlobalFilters(new GlobalExceptionFilter(logger));

  return appConfig;
}

export async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
  });
  app.useLogger(app.get(WINSTON_MODULE_NEST_PROVIDER));
  const { port } = configureApp(app);

  await app.listen(port);
}

if (require.main === module) {
  void bootstrap();
}
