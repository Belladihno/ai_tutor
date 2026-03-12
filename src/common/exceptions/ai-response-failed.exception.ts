import { HttpStatus } from '@nestjs/common';
import { DomainException } from './domain.exception';

export class AiResponseFailedException extends DomainException {
  constructor(message = 'Failed to generate an AI response') {
    super(HttpStatus.INTERNAL_SERVER_ERROR, 'AI_RESPONSE_FAILED', message);
  }
}
