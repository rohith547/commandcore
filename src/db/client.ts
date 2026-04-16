import { PrismaClient } from '@prisma/client';
import { createLogger } from '../logger';

const log = createLogger('db');

let _prisma: PrismaClient | null = null;

export function getPrisma(): PrismaClient {
  if (!_prisma) {
    _prisma = new PrismaClient({
      log: process.env.NODE_ENV === 'development'
        ? [{ emit: 'event', level: 'query' }, { emit: 'stdout', level: 'error' }]
        : [{ emit: 'stdout', level: 'error' }],
    });
  }
  return _prisma;
}

export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop: string | symbol) {
    const client = getPrisma();
    const val = (client as unknown as Record<string | symbol, unknown>)[prop];
    if (typeof val === 'function') return val.bind(client);
    return val;
  },
});

export async function connectDb(): Promise<void> {
  try {
    await getPrisma().$connect();
    log.info('Database connected');
  } catch (err) {
    log.error({ err }, 'Failed to connect to database');
    throw err;
  }
}

export async function disconnectDb(): Promise<void> {
  try {
    if (_prisma) {
      await _prisma.$disconnect();
      _prisma = null;
      log.info('Database disconnected');
    }
  } catch (err) {
    log.error({ err }, 'Error disconnecting from database');
  }
}

export async function checkDbHealth(): Promise<boolean> {
  try {
    await getPrisma().$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}
