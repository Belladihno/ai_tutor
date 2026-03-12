import type { StringValue } from 'ms';
import { EnvironmentVariables, NodeEnv } from './config.types';

const parseNumber = (value: string | undefined, fallback: number): number => {
  const parsedValue = Number.parseInt(value ?? `${fallback}`, 10);
  return Number.isNaN(parsedValue) ? fallback : parsedValue;
};

const parseBoolean = (value: string | undefined, fallback = false): boolean => {
  if (value === undefined) {
    return fallback;
  }

  return ['true', '1', 'yes', 'y'].includes(value.toLowerCase());
};

export default (): EnvironmentVariables => ({
  app: {
    port: parseNumber(process.env.PORT, 3000),
    nodeEnv: (process.env.NODE_ENV ?? 'development') as NodeEnv,
    url: process.env.APP_URL!,
    exposeResetTokens: parseBoolean(process.env.APP_EXPOSE_RESET_TOKENS, false),
  },
  database: {
    host: process.env.DB_HOST!,
    port: parseNumber(process.env.DB_PORT, 5432),
    username: process.env.DB_USERNAME!,
    password: process.env.DB_PASSWORD!,
    name: process.env.DB_DATABASE!,
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET!,
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN! as StringValue,
    refreshSecret: process.env.JWT_REFRESH_SECRET!,
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN! as StringValue,
  },
  redis: {
    host: process.env.REDIS_HOST!,
    port: parseNumber(process.env.REDIS_PORT, 6379),
  },
  gemini: {
    apiKey: process.env.GEMINI_API_KEY!,
    model: process.env.GEMINI_MODEL!,
    embeddingModel: process.env.GEMINI_EMBEDDING_MODEL!,
  },
  email: {
    resendApiKey: process.env.RESEND_API_KEY!,
    from: process.env.EMAIL_FROM!,
  },
});
