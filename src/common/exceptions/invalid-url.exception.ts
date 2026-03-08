import { HttpStatus } from '@nestjs/common';
import { DomainException } from './domain.exception';

export class InvalidUrlException extends DomainException {
  constructor(message = 'The provided URL is invalid or not allowed') {
    super(HttpStatus.BAD_REQUEST, 'INVALID_URL', message);
  }
}
