export type NodeEnv = 'development' | 'production' | 'test';

export interface EnvironmentVariables {
  app: {
    port: number;
    nodeEnv: NodeEnv;
    url: string;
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
    accessExpiresIn: string;
    refreshSecret: string;
    refreshExpiresIn: string;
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
