import { HttpException, HttpStatus } from '@nestjs/common';

interface DomainExceptionResponse {
  code: string;
  message: string;
}

export class DomainException extends HttpException {
  constructor(statusCode: HttpStatus, code: string, message: string) {
    const response: DomainExceptionResponse = {
      code,
      message,
    };

    super(response, statusCode);
  }
}
