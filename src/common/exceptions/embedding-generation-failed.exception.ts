import { HttpStatus } from '@nestjs/common';
import { DomainException } from './domain.exception';

export class EmbeddingGenerationFailedException extends DomainException {
  constructor(
    message = 'Failed to generate embeddings for the supplied content',
  ) {
    super(HttpStatus.INTERNAL_SERVER_ERROR, 'EMBEDDING_FAILED', message);
  }
}
