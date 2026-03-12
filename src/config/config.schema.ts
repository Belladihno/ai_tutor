import * as Joi from 'joi';

const nodeEnvironments = ['development', 'production', 'test'] as const;

export const configValidationSchema = Joi.object({
  PORT: Joi.number().integer().min(1).max(65535).default(3000),
  NODE_ENV: Joi.string()
    .valid(...nodeEnvironments)
    .default('development'),

  DB_HOST: Joi.string().trim().required(),
  DB_PORT: Joi.number().integer().min(1).max(65535).default(5432),
  DB_USERNAME: Joi.string().trim().required(),
  DB_PASSWORD: Joi.string().trim().required(),
  DB_DATABASE: Joi.string().trim().required(),

  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  JWT_ACCESS_EXPIRES_IN: Joi.string().trim().default('15m'),
  JWT_REFRESH_SECRET: Joi.string().min(32).required(),
  JWT_REFRESH_EXPIRES_IN: Joi.string().trim().default('7d'),

  REDIS_HOST: Joi.string().trim().required(),
  REDIS_PORT: Joi.number().integer().min(1).max(65535).default(6379),

  GEMINI_API_KEY: Joi.string().trim().required(),
  GEMINI_MODEL: Joi.string().trim().default('gemini-1.5-flash'),
  GEMINI_EMBEDDING_MODEL: Joi.string().trim().required(),

  RESEND_API_KEY: Joi.string().trim().required(),
  EMAIL_FROM: Joi.string()
    .trim()
    .email({ tlds: { allow: false } })
    .required(),

  APP_URL: Joi.string()
    .trim()
    .uri({ scheme: [/https?/] })
    .required(),
  APP_EXPOSE_RESET_TOKENS: Joi.boolean()
    .truthy('true')
    .falsy('false')
    .default(false),
});
