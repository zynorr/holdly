import { PrismaClient } from '@prisma/client';
import { env } from '../env';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient(
  env.DATABASE_URL ? { datasources: { db: { url: env.DATABASE_URL } } } : undefined,
);

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export async function checkDbConnection(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

/**
 * Connectivity alone is not enough: a reachable database with no migrations
 * answers `SELECT 1` and then fails every real query with a 500. Probing a table
 * that the session flow needs turns that into an actionable readiness failure.
 */
export async function checkDbSchema(): Promise<boolean> {
  try {
    await prisma.session.count();
    return true;
  } catch {
    return false;
  }
}
