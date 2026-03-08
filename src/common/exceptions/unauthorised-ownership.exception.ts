import { HttpStatus } from '@nestjs/common';
import { DomainException } from './domain.exception';

export class UnauthorisedOwnershipException extends DomainException {
  constructor(message = 'You do not have access to this resource') {
    super(HttpStatus.FORBIDDEN, 'ACCESS_DENIED', message);
  }
}
