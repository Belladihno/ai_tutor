import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { CacheModule } from './cache/cache.module';
import { CommonModule } from './common/common.module';
import { configValidationSchema } from './config/config.schema';
import configuration from './config/configuration';
import { CoursesModule } from './courses/courses.module';
import { CourseContentModule } from './course-content/course-content.module';
import { DatabaseModule } from './database/database.module';
import { EmailModule } from './email/email.module';
import { EmbeddingsModule } from './embeddings/embeddings.module';
import { EnrollmentsModule } from './enrollments/enrollments.module';
import { IngestionModule } from './ingestion/ingestion.module';
import { JobsModule } from './jobs/jobs.module';
import { LoggerModule } from './logger/logger.module';
import { AiModule } from './ai/ai.module';
import { ChatModule } from './chat/chat.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      expandVariables: true,
      load: [configuration],
      validationSchema: configValidationSchema,
      validationOptions: {
        abortEarly: false,
        allowUnknown: true,
        stripUnknown: true,
      },
    }),
    EventEmitterModule.forRoot(),
    CqrsModule,
    DatabaseModule,
    AuthModule,
    EmailModule,
    CoursesModule,
    CourseContentModule,
    EmbeddingsModule,
    EnrollmentsModule,
    IngestionModule,
    AiModule,
    ChatModule,
    CacheModule,
    CommonModule,
    JobsModule,
    LoggerModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
