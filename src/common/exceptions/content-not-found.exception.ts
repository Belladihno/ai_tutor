import { HttpStatus } from '@nestjs/common';
import { DomainException } from './domain.exception';

export class ContentNotFoundException extends DomainException {
  constructor(message = 'Content not found') {
    super(HttpStatus.NOT_FOUND, 'CONTENT_NOT_FOUND', message);
  }
}
