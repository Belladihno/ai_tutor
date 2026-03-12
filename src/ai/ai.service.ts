import { BadRequestException, Injectable } from '@nestjs/common';
import {
  GoogleGenerativeAI,
  type GenerativeModel,
  type GenerationConfig,
  type GenerateContentRequest,
} from '@google/generative-ai';
import { ConfigService } from '@nestjs/config';
import { EnvironmentVariables } from '../config/config.types';
import { AppLogger } from '../logger/logger.service';
import { AiResponseFailedException } from '../common/exceptions/ai-response-failed.exception';

const SYSTEM_INSTRUCTION = [
  'You are an AI tutor for an online learning platform.',
  'Use only the provided course content to answer questions.',
  'If the answer is not contained in the context, say you do not know.',
  'Be concise, clear, and educational.',
].join(' ');

interface GenerateAnswerOptions {
  temperature?: number;
  maxOutputTokens?: number;
  topP?: number;
  topK?: number;
}

@Injectable()
export class AIService {
  private readonly model: GenerativeModel;

  constructor(
    private readonly configService: ConfigService<EnvironmentVariables, true>,
    private readonly logger: AppLogger,
  ) {
    const geminiConfig =
      this.configService.getOrThrow<EnvironmentVariables['gemini']>('gemini');
    const client = new GoogleGenerativeAI(geminiConfig.apiKey);
    this.model = client.getGenerativeModel({
      model: geminiConfig.model,
      systemInstruction: SYSTEM_INSTRUCTION,
    });
  }

  buildPrompt(question: string, contextChunks: string[]): string {
    const sanitizedQuestion = this.normalizeText(question);
    const context = contextChunks
      .map((chunk, index) => `[${index + 1}] ${this.normalizeText(chunk)}`)
      .join('\n\n');

    const contextBlock =
      context.length > 0 ? context : 'No relevant course content was provided.';

    return [
      'Context:',
      contextBlock,
      '',
      'Question:',
      sanitizedQuestion,
      '',
      'Answer:',
    ].join('\n');
  }

  async generateAnswer(
    question: string,
    contextChunks: string[],
    options: GenerateAnswerOptions = {},
  ): Promise<string> {
    if (!question || question.trim().length === 0) {
      throw new BadRequestException({
        code: 'INVALID_QUESTION',
        message: 'Question cannot be empty',
      });
    }

    const prompt = this.buildPrompt(question, contextChunks);
    const generationConfig = this.buildGenerationConfig(options);

    const request: GenerateContentRequest = {
      contents: [
        {
          role: 'user',
          parts: [{ text: prompt }],
        },
      ],
    };

    if (generationConfig) {
      request.generationConfig = generationConfig;
    }

    try {
      const result = await this.model.generateContent(request);
      const text = result.response.text();

      if (!text || text.trim().length === 0) {
        throw new AiResponseFailedException('AI returned an empty response');
      }

      return text.trim();
    } catch (error) {
      this.logger.error(
        'Failed to generate AI response',
        error instanceof Error ? error.stack : undefined,
        AIService.name,
      );
      if (error instanceof AiResponseFailedException) {
        throw error;
      }

      throw new AiResponseFailedException();
    }
  }

  private normalizeText(value: string): string {
    return value.replace(/\s+/g, ' ').trim();
  }

  private buildGenerationConfig(
    options: GenerateAnswerOptions,
  ): GenerationConfig | undefined {
    if (
      options.temperature === undefined &&
      options.maxOutputTokens === undefined &&
      options.topP === undefined &&
      options.topK === undefined
    ) {
      return undefined;
    }

    return {
      temperature: options.temperature,
      maxOutputTokens: options.maxOutputTokens,
      topP: options.topP,
      topK: options.topK,
    };
  }
}
