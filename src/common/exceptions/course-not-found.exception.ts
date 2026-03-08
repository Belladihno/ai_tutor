import { HttpStatus } from '@nestjs/common';
import { DomainException } from './domain.exception';

export class CourseNotFoundException extends DomainException {
  constructor(message = 'The requested course does not exist') {
    super(HttpStatus.NOT_FOUND, 'COURSE_NOT_FOUND', message);
  }
}
