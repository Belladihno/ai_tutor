import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Course } from '../courses/entities/course.entity';
import { CourseNotFoundException } from '../common/exceptions/course-not-found.exception';
import type { AuthenticatedUser } from '../common/types/auth.types';
import { UserRole } from '../common/types/user.types';
import { requireAuthenticatedUserId } from '../common/utils/auth.utils';
import { ChatSession } from './entities/chat-session.entity';
import { CreateChatSessionDto } from './dto/create-chat-session.dto';
import { ChatSessionNotFoundException } from '../common/exceptions/chat-session-not-found.exception';

@Injectable()
export class ChatService {
  constructor(
    @InjectRepository(ChatSession)
    private readonly chatSessionRepository: Repository<ChatSession>,
    @InjectRepository(Course)
    private readonly courseRepository: Repository<Course>,
  ) {}

  async createSession(
    dto: CreateChatSessionDto,
    currentUser: AuthenticatedUser,
  ): Promise<ChatSession> {
    const course = await this.courseRepository.findOne({
      where: { id: dto.courseId },
    });

    if (!course) {
      throw new CourseNotFoundException();
    }

    if (!course.isPublished && currentUser.role !== UserRole.ADMIN) {
      throw new CourseNotFoundException();
    }

    const userId = requireAuthenticatedUserId(currentUser);

    const session = this.chatSessionRepository.create({
      userId,
      courseId: course.id,
    });

    return this.chatSessionRepository.save(session);
  }

  async getSessionForUser(
    sessionId: string,
    currentUser: AuthenticatedUser,
  ): Promise<ChatSession> {
    const where =
      currentUser.role === UserRole.ADMIN
        ? { id: sessionId }
        : {
            id: sessionId,
            userId: requireAuthenticatedUserId(currentUser),
          };

    const session = await this.chatSessionRepository.findOne({
      where,
    });

    if (!session) {
      throw new ChatSessionNotFoundException();
    }

    return session;
  }
}
