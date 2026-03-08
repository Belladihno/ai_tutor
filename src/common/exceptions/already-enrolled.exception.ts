import { HttpStatus } from '@nestjs/common';
import { DomainException } from './domain.exception';

export class AlreadyEnrolledException extends DomainException {
  constructor(message = 'You are already enrolled in this course') {
    super(HttpStatus.CONFLICT, 'ALREADY_ENROLLED', message);
  }
}
