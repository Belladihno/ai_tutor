import { BadRequestException } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import pgvector from 'pgvector';
import { TaskType } from '@google/generative-ai';
import { AskQuestionCommand } from '../ask-question.command';
import { ChatSession } from '../../entities/chat-session.entity';
import { ChatMessage } from '../../entities/chat-message.entity';
import { ChatMessageRole } from '../../chat.types';
import { ChatSessionNotFoundException } from '../../../common/exceptions/chat-session-not-found.exception';
import { CacheService } from '../../../cache/cache.service';
import { EmbeddingsService } from '../../../embeddings/embeddings.service';
import { AIService } from '../../../ai/ai.service';
import { CourseContent } from '../../../course-content/entities/course-content.entity';
import { UserPlan, UserRole } from '../../../common/types/user.types';
import { requireAuthenticatedUserId } from '../../../common/utils/auth.utils';

interface AskQuestionResult {
  answer: string;
  cached: boolean;
}

@CommandHandler(AskQuestionCommand)
export class AskQuestionHandler implements ICommandHandler<
  AskQuestionCommand,
  AskQuestionResult
> {
  constructor(
    @InjectRepository(ChatSession)
    private readonly chatSessionRepository: Repository<ChatSession>,
    @InjectRepository(ChatMessage)
    private readonly chatMessageRepository: Repository<ChatMessage>,
    @InjectRepository(CourseContent)
    private readonly courseContentRepository: Repository<CourseContent>,
    private readonly cacheService: CacheService,
    private readonly embeddingsService: EmbeddingsService,
    private readonly aiService: AIService,
    private readonly dataSource: DataSource,
  ) {}

  async execute(command: AskQuestionCommand): Promise<AskQuestionResult> {
    const question = command.question?.trim() ?? '';

    if (!question) {
      throw new BadRequestException({
        code: 'INVALID_QUESTION',
        message: 'Question cannot be empty',
      });
    }

    const session = await this.getSessionForUser(
      command.sessionId,
      command.currentUser,
    );

    let answer = await this.cacheService.getCachedAiAnswer<string>(
      session.courseId,
      question,
    );
    let cached = true;

    if (!answer) {
      cached = false;
      const embedding = await this.embeddingsService.generateEmbedding(
        question,
        TaskType.RETRIEVAL_QUERY,
      );

      const contextChunks = await this.fetchContextChunks(
        session.courseId,
        embedding,
      );

      answer = await this.aiService.generateAnswer(question, contextChunks);

      await this.cacheService.cacheAiAnswer(session.courseId, question, answer);
    }

    await this.dataSource.transaction(async (manager) => {
      const messageRepo = manager.getRepository(ChatMessage);

      const userMessage = messageRepo.create({
        sessionId: session.id,
        role: ChatMessageRole.USER,
        content: question,
      });

      const assistantMessage = messageRepo.create({
        sessionId: session.id,
        role: ChatMessageRole.ASSISTANT,
        content: answer,
      });

      await messageRepo.save([userMessage, assistantMessage]);
    });

    if (
      command.currentUser.role !== UserRole.ADMIN &&
      command.currentUser.plan === UserPlan.FREE
    ) {
      const userId = requireAuthenticatedUserId(command.currentUser);
      await this.cacheService.incrementDailyQuestionCount(userId);
    }

    return {
      answer,
      cached,
    };
  }

  private async getSessionForUser(
    sessionId: string,
    currentUser: AskQuestionCommand['currentUser'],
  ): Promise<ChatSession> {
    const where =
      currentUser.role === UserRole.ADMIN
        ? { id: sessionId }
        : { id: sessionId, userId: requireAuthenticatedUserId(currentUser) };

    const session = await this.chatSessionRepository.findOne({ where });

    if (!session) {
      throw new ChatSessionNotFoundException();
    }

    return session;
  }

  private async fetchContextChunks(
    courseId: string,
    embedding: number[],
  ): Promise<string[]> {
    if (embedding.length === 0) {
      return [];
    }

    const embeddingSql = pgvector.toSql(embedding) as string;

    const chunks = await this.courseContentRepository
      .createQueryBuilder('content')
      .where('content.courseId = :courseId', { courseId })
      .andWhere('content.embedding IS NOT NULL')
      .orderBy('content.embedding <=> :embedding', 'ASC')
      .setParameter('embedding', embeddingSql)
      .limit(5)
      .getMany();

    return chunks.map((chunk) => chunk.body);
  }
}
