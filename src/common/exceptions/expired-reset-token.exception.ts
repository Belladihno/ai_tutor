import { HttpStatus } from '@nestjs/common';
import { DomainException } from './domain.exception';

export class ExpiredResetTokenException extends DomainException {
  constructor(message = 'The password reset token has expired') {
    super(HttpStatus.BAD_REQUEST, 'RESET_TOKEN_EXPIRED', message);
  }
}
