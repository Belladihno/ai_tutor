import { WinstonModuleOptions } from 'nest-winston';
import * as winston from 'winston';
import { EnvironmentVariables } from '../config/config.types';

type LoggerConfigContext = Pick<EnvironmentVariables, 'app'>;

const formatNestTimestamp = (value?: string): string => {
  const date = value ? new Date(value) : new Date();

  return new Intl.DateTimeFormat('en-US', {
    month: '2-digit',
    day: '2-digit',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(date);
};

const toLogString = (value: unknown): string => {
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'bigint' ||
    typeof value === 'boolean'
  ) {
    return `${value}`;
  }

  return '';
};

const formatNestLevel = (level: string): string => {
  switch (level.toLowerCase()) {
    case 'info':
      return 'LOG';
    case 'warn':
      return 'WARN';
    case 'error':
      return 'ERROR';
    case 'debug':
      return 'DEBUG';
    case 'verbose':
      return 'VERBOSE';
    default:
      return level.toUpperCase();
  }
};

export const buildWinstonOptions = ({
  app,
}: LoggerConfigContext): WinstonModuleOptions => {
  const isProduction = app.nodeEnv === 'production';

  return {
    level: app.nodeEnv === 'development' ? 'debug' : 'info',
    defaultMeta: {
      service: 'ai_tutor_api',
      environment: app.nodeEnv,
    },
    format: isProduction
      ? winston.format.combine(
          winston.format.timestamp(),
          winston.format.ms(),
          winston.format.errors({ stack: true }),
          winston.format.metadata({
            fillExcept: ['message', 'level', 'timestamp', 'ms'],
          }),
          winston.format.json(),
        )
      : winston.format.combine(
          winston.format.timestamp(),
          winston.format.ms(),
          winston.format.errors({ stack: true }),
          winston.format.printf(
            ({ context, level, message, ms, stack, timestamp }) => {
              const upperLevel = formatNestLevel(level).padStart(7, ' ');
              const contextLabel = toLogString(context);
              const durationLabel = toLogString(ms);
              const traceLabel = toLogString(stack);
              const logMessage = toLogString(message);
              const logTimestamp =
                typeof timestamp === 'string' ? timestamp : undefined;

              return `[Nest] ${process.pid}  - ${formatNestTimestamp(logTimestamp)}${upperLevel}${contextLabel ? ` [${contextLabel}]` : ''} ${logMessage}${durationLabel ? ` ${durationLabel}` : ''}${traceLabel ? `\n${traceLabel}` : ''}`;
            },
          ),
        ),
    transports: [new winston.transports.Console()],
  };
};
