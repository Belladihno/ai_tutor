import { HttpStatus } from '@nestjs/common';
import { DomainException } from './domain.exception';

export class DailyLimitExceededException extends DomainException {
  constructor(
    message = "You've reached your daily question limit. Upgrade to Pro for unlimited questions.",
  ) {
    super(HttpStatus.TOO_MANY_REQUESTS, 'DAILY_LIMIT_EXCEEDED', message);
  }
}
