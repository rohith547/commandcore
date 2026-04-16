import pino, { type Logger } from 'pino';

let _logger: Logger | null = null;

function buildLogger(): Logger {
  const level = process.env.LOG_LEVEL || 'info';
  const isDev = process.env.NODE_ENV === 'development';
  const isTest = process.env.NODE_ENV === 'test';

  if (isTest || level === 'silent') {
    return pino({ level: 'silent' });
  }

  if (isDev) {
    return pino({
      level,
      transport: {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:standard',
          ignore: 'pid,hostname',
        },
      },
    });
  }

  return pino({
    level,
    formatters: {
      level: (label) => ({ level: label }),
    },
    timestamp: pino.stdTimeFunctions.isoTime,
  });
}

export function getRootLogger(): Logger {
  if (!_logger) {
    _logger = buildLogger();
  }
  return _logger;
}

export function createLogger(context: string): Logger {
  return getRootLogger().child({ context });
}

export function createCorrelatedLogger(context: string, correlationId: string): Logger {
  return getRootLogger().child({ context, correlationId });
}

export const logger = new Proxy({} as Logger, {
  get(_target, prop: string | symbol) {
    const root = getRootLogger();
    const val = (root as unknown as Record<string | symbol, unknown>)[prop];
    if (typeof val === 'function') return val.bind(root);
    return val;
  },
});
