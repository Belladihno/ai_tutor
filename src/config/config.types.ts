import type { StringValue } from 'ms';

export type NodeEnv = 'development' | 'production' | 'test';

export interface EnvironmentVariables {
  app: {
    port: number;
    nodeEnv: NodeEnv;
    url: string;
    exposeResetTokens: boolean;
  };
  database: {
    host: string;
    port: number;
    username: string;
    password: string;
    name: string;
  };
  jwt: {
    accessSecret: string;
    accessExpiresIn: StringValue;
    refreshSecret: string;
    refreshExpiresIn: StringValue;
  };
  redis: {
    host: string;
    port: number;
  };
  gemini: {
    apiKey: string;
    model: string;
    embeddingModel: string;
  };
  email: {
    resendApiKey: string;
    from: string;
  };
}
