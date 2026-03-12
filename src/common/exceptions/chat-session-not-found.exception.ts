import { HttpStatus } from '@nestjs/common';
import { DomainException } from './domain.exception';

export class ChatSessionNotFoundException extends DomainException {
  constructor(message = 'Chat session not found') {
    super(HttpStatus.NOT_FOUND, 'CHAT_SESSION_NOT_FOUND', message);
  }
}
