import { HttpStatus } from '@nestjs/common';
import { DomainException } from './domain.exception';

export class NotEnrolledException extends DomainException {
  constructor(
    message = 'You must be enrolled in this course to access this resource',
  ) {
    super(HttpStatus.FORBIDDEN, 'NOT_ENROLLED', message);
  }
}
