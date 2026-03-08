import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { AppLogger } from '../../logger/logger.service';
import { AuthenticatedRequest } from '../types/auth.types';

const INTERNAL_SERVER_ERROR_STATUS_CODE = 500;

interface ErrorResponseBody {
  success: false;
  error: {
    code: string;
    message: string;
  };
  statusCode: number;
  timestamp: string;
  path: string;
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(private readonly logger: AppLogger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') {
      return;
    }

    const ctx = host.switchToHttp();
    const request = ctx.getRequest<AuthenticatedRequest>();
    const response = ctx.getResponse<Response>();

    const isHttpException = exception instanceof HttpException;
    const statusCode = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    if (!isHttpException && exception instanceof Error) {
      this.logger.error(
        exception.message,
        exception.stack,
        GlobalExceptionFilter.name,
        {
          method: request.method,
          path: request.url,
          userId: request.user?.id ?? request.user?.sub ?? null,
        },
      );
    }

    response.status(statusCode).json(
      this.buildErrorResponse({
        exception,
        path: request.url,
        statusCode,
      }),
    );
  }

  private buildErrorResponse({
    exception,
    path,
    statusCode,
  }: {
    exception: unknown;
    path: string;
    statusCode: number;
  }): ErrorResponseBody {
    const exceptionResponse =
      exception instanceof HttpException ? exception.getResponse() : undefined;

    return {
      success: false,
      error: {
        code: this.getErrorCode(exceptionResponse, statusCode),
        message: this.getErrorMessage(exception, exceptionResponse, statusCode),
      },
      statusCode,
      timestamp: new Date().toISOString(),
      path,
    };
  }

  private getErrorCode(exceptionResponse: unknown, statusCode: number): string {
    if (
      this.isObject(exceptionResponse) &&
      typeof exceptionResponse.code === 'string'
    ) {
      return exceptionResponse.code;
    }

    return HttpStatus[statusCode] ?? 'INTERNAL_SERVER_ERROR';
  }

  private getErrorMessage(
    exception: unknown,
    exceptionResponse: unknown,
    statusCode: number,
  ): string {
    if (
      this.isObject(exceptionResponse) &&
      Array.isArray(exceptionResponse.message)
    ) {
      return exceptionResponse.message.join(', ');
    }

    if (
      this.isObject(exceptionResponse) &&
      typeof exceptionResponse.message === 'string'
    ) {
      return exceptionResponse.message;
    }

    if (typeof exceptionResponse === 'string') {
      return exceptionResponse;
    }

    if (statusCode === INTERNAL_SERVER_ERROR_STATUS_CODE) {
      return 'Internal server error';
    }

    if (exception instanceof Error && exception.message) {
      return exception.message;
    }

    return 'Request failed';
  }

  private isObject(
    value: unknown,
  ): value is Record<string, unknown> & { message?: unknown; code?: unknown } {
    return typeof value === 'object' && value !== null;
  }
}
