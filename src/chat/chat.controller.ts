import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import type { AuthenticatedUser } from '../common/types/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { CheckDailyQuestionLimit } from '../common/guards/plan.guard';
import {
  EnrollmentGuard,
  RequireEnrollment,
} from '../common/guards/enrollment.guard';
import { PlanGuard } from '../common/guards/plan.guard';
import { ChatService } from './chat.service';
import { CreateChatSessionDto } from './dto/create-chat-session.dto';
import { AskQuestionDto } from './dto/ask-question.dto';
import { AskQuestionCommand } from './commands/ask-question.command';
import { GetChatSessionsQuery } from './queries/get-chat-sessions.query';
import { GetChatMessagesQuery } from './queries/get-chat-messages.query';

@Controller('api/v1/chat')
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @UseGuards(EnrollmentGuard)
  @RequireEnrollment({ courseIdSource: 'body', courseIdKey: 'courseId' })
  @Post('sessions')
  async createSession(
    @Body() dto: CreateChatSessionDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<unknown> {
    return this.chatService.createSession(dto, currentUser);
  }

  @Get('sessions')
  async getSessions(
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<unknown> {
    return this.queryBus.execute(new GetChatSessionsQuery(currentUser));
  }

  @Get('sessions/:id')
  async getMessages(
    @Param('id') sessionId: string,
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<unknown> {
    return this.queryBus.execute(
      new GetChatMessagesQuery(sessionId, currentUser),
    );
  }

  @UseGuards(PlanGuard, EnrollmentGuard)
  @CheckDailyQuestionLimit({ dailyLimit: 5 })
  @RequireEnrollment({ resource: 'chat-session', resourceIdKey: 'id' })
  @Post('sessions/:id/messages')
  async askQuestion(
    @Param('id') sessionId: string,
    @Body() dto: AskQuestionDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<unknown> {
    return this.commandBus.execute(
      new AskQuestionCommand(sessionId, dto.question, currentUser),
    );
  }
}
