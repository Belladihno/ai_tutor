import { randomUUID } from 'crypto';
import {
  BeforeInsert,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { ChatMessageRole } from '../chat.types';
import { ChatSession } from './chat-session.entity';

@Entity({ name: 'chat_messages' })
@Index('IDX_chat_messages_session_id', ['sessionId'])
export class ChatMessage {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ name: 'session_id', type: 'uuid' })
  sessionId: string;

  @ManyToOne(() => ChatSession, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session: ChatSession;

  @Column({
    type: 'enum',
    enum: ChatMessageRole,
    enumName: 'chat_message_role_enum',
  })
  role: ChatMessageRole;

  @Column({ type: 'text' })
  content: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @BeforeInsert()
  assignId(): void {
    this.id = this.id ?? randomUUID();
  }
}
