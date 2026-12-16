import { PrismaClient, Prisma } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const resolvedDbUrl =
  process.env.DB_POSTGRES_URL ||
  process.env.DB_DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.DATABASE_URL;

export const prisma: PrismaClient =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(resolvedDbUrl ? { datasourceUrl: resolvedDbUrl } : {}),
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export type DbClient = PrismaClient | Prisma.TransactionClient;

/**
 * Acquires a PostgreSQL row-level exclusive lock (SELECT ... FOR UPDATE)
 * inside an active transaction to prevent double-spend / double-buy races.
 */
export async function lockRowForUpdate(
  tx: Prisma.TransactionClient,
  table: 'DiamondAsset' | 'RetailListing' | 'WholesaleListing' | 'EscrowAccount' | 'RetailOrder' | 'WholesaleBid',
  id: string
): Promise<boolean> {
  // Table name is strictly whitelisted by TypeScript union + runtime switch
  let rows: Array<{ id: string }>;
  switch (table) {
    case 'DiamondAsset':
      rows = await tx.$queryRaw`SELECT id FROM "DiamondAsset" WHERE id = ${id} FOR UPDATE`;
      break;
    case 'RetailListing':
      rows = await tx.$queryRaw`SELECT id FROM "RetailListing" WHERE id = ${id} FOR UPDATE`;
      break;
    case 'WholesaleListing':
      rows = await tx.$queryRaw`SELECT id FROM "WholesaleListing" WHERE id = ${id} FOR UPDATE`;
      break;
    case 'EscrowAccount':
      rows = await tx.$queryRaw`SELECT id FROM "EscrowAccount" WHERE id = ${id} FOR UPDATE`;
      break;
    case 'RetailOrder':
      rows = await tx.$queryRaw`SELECT id FROM "RetailOrder" WHERE id = ${id} FOR UPDATE`;
      break;
    case 'WholesaleBid':
      rows = await tx.$queryRaw`SELECT id FROM "WholesaleBid" WHERE id = ${id} FOR UPDATE`;
      break;
  }
  return rows.length > 0;
}
