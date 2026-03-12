import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { OnEvent } from '@nestjs/event-emitter';
import {
  GoogleGenerativeAI,
  TaskType,
  type GenerativeModel,
} from '@google/generative-ai';
import { Queue } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import { EnvironmentVariables } from '../config/config.types';
import { AppLogger } from '../logger/logger.service';
import { EmbeddingGenerationFailedException } from '../common/exceptions/embedding-generation-failed.exception';
import { COURSE_PUBLISHED_EVENT } from '../courses/courses.constants';
import type { CoursePublishedEvent } from '../courses/events/course-published.event';
import { CONTENT_ADDED_EVENT } from '../course-content/course-content.constants';
import type { ContentAddedEvent } from '../course-content/events/content-added.event';
import { EMBED_CONTENT_QUEUE } from '../jobs/jobs.constants';
import { EmbedContentJobPayload } from './embeddings.types';

@Injectable()
export class EmbeddingsService {
  private readonly model: GenerativeModel;

  constructor(
    private readonly configService: ConfigService<EnvironmentVariables, true>,
    private readonly logger: AppLogger,
    @InjectQueue(EMBED_CONTENT_QUEUE)
    private readonly embedContentQueue: Queue<EmbedContentJobPayload>,
  ) {
    const geminiConfig =
      this.configService.getOrThrow<EnvironmentVariables['gemini']>('gemini');
    const client = new GoogleGenerativeAI(geminiConfig.apiKey);
    this.model = client.getGenerativeModel({
      model: geminiConfig.embeddingModel,
    });
  }

  async generateEmbedding(
    text: string,
    taskType: TaskType = TaskType.RETRIEVAL_DOCUMENT,
  ): Promise<number[]> {
    const normalizedText = this.normalizeText(text);

    try {
      const response = await this.model.embedContent({
        content: {
          role: 'user',
          parts: [{ text: normalizedText }],
        },
        taskType,
      });

      return response.embedding.values;
    } catch (error) {
      this.logger.error(
        'Failed to generate embedding',
        error instanceof Error ? error.stack : undefined,
        EmbeddingsService.name,
      );
      throw new EmbeddingGenerationFailedException();
    }
  }

  async generateEmbeddings(
    texts: string[],
    taskType: TaskType = TaskType.RETRIEVAL_DOCUMENT,
  ): Promise<number[][]> {
    const normalizedTexts = texts.map((text) => this.normalizeText(text));

    try {
      const response = await this.model.batchEmbedContents({
        requests: normalizedTexts.map((text) => ({
          content: {
            role: 'user',
            parts: [{ text }],
          },
          taskType,
        })),
      });

      return response.embeddings.map((embedding) => embedding.values);
    } catch (error) {
      this.logger.error(
        'Failed to generate embeddings',
        error instanceof Error ? error.stack : undefined,
        EmbeddingsService.name,
        {
          count: texts.length,
        },
      );
      throw new EmbeddingGenerationFailedException();
    }
  }

  @OnEvent(COURSE_PUBLISHED_EVENT, { async: true })
  async handleCoursePublished(event: CoursePublishedEvent): Promise<void> {
    await this.enqueueEmbeddingJob({
      reason: COURSE_PUBLISHED_EVENT,
      courseId: event.courseId,
    });
  }

  @OnEvent(CONTENT_ADDED_EVENT, { async: true })
  async handleContentAdded(event: ContentAddedEvent): Promise<void> {
    await this.enqueueEmbeddingJob({
      reason: CONTENT_ADDED_EVENT,
      courseId: event.courseId,
      contentIds: event.contentIds,
    });
  }

  private async enqueueEmbeddingJob(
    payload: EmbedContentJobPayload,
  ): Promise<void> {
    try {
      await this.embedContentQueue.add('embed-content', payload);
    } catch (error) {
      this.logger.error(
        'Failed to enqueue embedding job',
        error instanceof Error ? error.stack : undefined,
        EmbeddingsService.name,
        {
          reason: payload.reason,
          courseId: payload.courseId,
        },
      );
      throw new EmbeddingGenerationFailedException(
        'Failed to enqueue embedding job',
      );
    }
  }

  private normalizeText(text: string): string {
    const normalizedText = text.replace(/\s+/g, ' ').trim();

    if (!normalizedText) {
      throw new EmbeddingGenerationFailedException(
        'Embedding input cannot be empty',
      );
    }

    return normalizedText;
  }
}
