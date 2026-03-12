import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GetChatMessagesQuery } from '../get-chat-messages.query';
import { ChatMessage } from '../../entities/chat-message.entity';
import { ChatSession } from '../../entities/chat-session.entity';
import { ChatSessionNotFoundException } from '../../../common/exceptions/chat-session-not-found.exception';
import { UserRole } from '../../../common/types/user.types';
import { requireAuthenticatedUserId } from '../../../common/utils/auth.utils';

@QueryHandler(GetChatMessagesQuery)
export class GetChatMessagesHandler implements IQueryHandler<
  GetChatMessagesQuery,
  ChatMessage[]
> {
  constructor(
    @InjectRepository(ChatMessage)
    private readonly chatMessageRepository: Repository<ChatMessage>,
    @InjectRepository(ChatSession)
    private readonly chatSessionRepository: Repository<ChatSession>,
  ) {}

  async execute(query: GetChatMessagesQuery): Promise<ChatMessage[]> {
    const sessionWhere =
      query.currentUser.role === UserRole.ADMIN
        ? { id: query.sessionId }
        : {
            id: query.sessionId,
            userId: requireAuthenticatedUserId(query.currentUser),
          };

    const session = await this.chatSessionRepository.findOne({
      where: sessionWhere,
    });

    if (!session) {
      throw new ChatSessionNotFoundException();
    }

    return this.chatMessageRepository.find({
      where: {
        sessionId: session.id,
      },
      order: {
        createdAt: 'ASC',
      },
    });
  }
}
