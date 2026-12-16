import { execSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';

const dbUrl =
  process.env.DB_POSTGRES_URL ||
  process.env.DB_DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.DATABASE_URL;

if (!dbUrl || dbUrl.includes('YOUR_CLOUD_POSTGRES_URL') || dbUrl.includes('localhost')) {
  console.log('[vercel-db-init] Skipping cloud DB init (no remote Postgres URL detected).');
  process.exit(0);
}

const env = { ...process.env, DATABASE_URL: dbUrl };

console.log('[vercel-db-init] Syncing Prisma schema to cloud PostgreSQL...');
execSync('npx prisma db push --skip-generate', { stdio: 'inherit', env });

const prisma = new PrismaClient({ datasourceUrl: dbUrl });
try {
  const userCount = await prisma.user.count();
  if (userCount === 0) {
    console.log('[vercel-db-init] Empty database detected — seeding Lumiere demo accounts...');
    execSync('npx tsx prisma/seed.ts', { stdio: 'inherit', env });
  } else {
    console.log(`[vercel-db-init] Database already seeded (${userCount} users found).`);
  }
} finally {
  await prisma.$disconnect();
}
