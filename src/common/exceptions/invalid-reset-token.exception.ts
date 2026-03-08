import { HttpStatus } from '@nestjs/common';
import { DomainException } from './domain.exception';

export class InvalidResetTokenException extends DomainException {
  constructor(message = 'The password reset token is invalid') {
    super(HttpStatus.BAD_REQUEST, 'INVALID_RESET_TOKEN', message);
  }
}
