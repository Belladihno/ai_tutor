import { HttpStatus } from '@nestjs/common';
import { DomainException } from './domain.exception';

export class ContentIngestionFailedException extends DomainException {
  constructor(message = 'Failed to ingest content from the supplied source') {
    super(HttpStatus.INTERNAL_SERVER_ERROR, 'INGESTION_FAILED', message);
  }
}
