import { Module } from '@nestjs/common';
import { JobsModule } from '../jobs/jobs.module';
import { EmbeddingsService } from './embeddings.service';

@Module({
  imports: [JobsModule],
  providers: [EmbeddingsService],
  exports: [EmbeddingsService],
})
export class EmbeddingsModule {}
