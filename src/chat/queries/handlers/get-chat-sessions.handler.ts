import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GetChatSessionsQuery } from '../get-chat-sessions.query';
import { ChatSession } from '../../entities/chat-session.entity';
import { UserRole } from '../../../common/types/user.types';
import { requireAuthenticatedUserId } from '../../../common/utils/auth.utils';

@QueryHandler(GetChatSessionsQuery)
export class GetChatSessionsHandler implements IQueryHandler<
  GetChatSessionsQuery,
  ChatSession[]
> {
  constructor(
    @InjectRepository(ChatSession)
    private readonly chatSessionRepository: Repository<ChatSession>,
  ) {}

  async execute(query: GetChatSessionsQuery): Promise<ChatSession[]> {
    const where =
      query.currentUser.role === UserRole.ADMIN
        ? {}
        : { userId: requireAuthenticatedUserId(query.currentUser) };

    return this.chatSessionRepository.find({
      where,
      relations: {
        course: true,
      },
      order: {
        updatedAt: 'DESC',
      },
    });
  }
}
