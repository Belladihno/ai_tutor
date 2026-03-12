import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CqrsModule } from '@nestjs/cqrs';
import { CacheModule } from '../cache/cache.module';
import { EmbeddingsModule } from '../embeddings/embeddings.module';
import { AiModule } from '../ai/ai.module';
import { CourseContent } from '../course-content/entities/course-content.entity';
import { Course } from '../courses/entities/course.entity';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { ChatMessage } from './entities/chat-message.entity';
import { ChatSession } from './entities/chat-session.entity';
import { AskQuestionHandler } from './commands/handlers/ask-question.handler';
import { GetChatSessionsHandler } from './queries/handlers/get-chat-sessions.handler';
import { GetChatMessagesHandler } from './queries/handlers/get-chat-messages.handler';

@Module({
  imports: [
    CqrsModule,
    CacheModule,
    EmbeddingsModule,
    AiModule,
    TypeOrmModule.forFeature([ChatSession, ChatMessage, Course, CourseContent]),
  ],
  controllers: [ChatController],
  providers: [
    ChatService,
    AskQuestionHandler,
    GetChatSessionsHandler,
    GetChatMessagesHandler,
  ],
  exports: [ChatService],
})
export class ChatModule {}
