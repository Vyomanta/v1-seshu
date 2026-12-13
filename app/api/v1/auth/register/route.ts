import { NextRequest } from 'next/server';
import { z } from 'zod';
import {
  attachSessionCookies,
  createUserSession,
  hashPassword,
  roleDashboardPath,
} from '@/lib/server/auth';
import { writeAuditLog } from '@/lib/server/audit';
import { prisma } from '@/lib/server/db';
import { created, Errors } from '@/lib/server/errors';
import { formatUsdFromCents, generateReferenceCode } from '@/lib/server/format';
import {
  enforceRateLimit,
  getRequestMeta,
  parseJsonBody,
  withRouteHandler,
} from '@/lib/server/http';

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full legal name is required').max(120),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z
    .string()
    .min(8, 'Vault passcode must be at least 8 characters')
    .max(128),
});

export const POST = withRouteHandler(async (req: NextRequest) => {
  const meta = getRequestMeta(req);
  enforceRateLimit(`register:${meta.ipAddress ?? 'local'}`, 10, 60_000);

  const body = await parseJsonBody(req, registerSchema);

  const existing = await prisma.user.findUnique({
    where: { email: body.email },
    select: { id: true },
  });
  if (existing) {
    throw Errors.conflict('An account with this email already exists');
  }

  const passwordHash = await hashPassword(body.password);
  const collectorAlias = `Private Collector #${generateReferenceCode('LUM')}`;
  // Starter escrow credit for newly registered collectors in dev/demo; 0 in production
  const initialCreditCents =
    process.env.NODE_ENV === 'production' ? 0n : 2_000_000_00n;

  const user = await prisma.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: {
        email: body.email,
        passwordHash,
        fullName: body.fullName,
        collectorAlias,
        role: 'CUSTOMER', // Public self-registration is strictly CUSTOMER only
        kycStatus: process.env.NODE_ENV === 'production' ? 'PENDING' : 'VERIFIED',
        escrowAccount: {
          create: {
            accountType: 'CUSTOMER_CASH_VAULT',
            availableCents: initialCreditCents,
            lockedCents: 0n,
          },
        },
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        collectorAlias: true,
        role: true,
        kycStatus: true,
      },
    });

    await writeAuditLog(tx, {
      actorUserId: u.id,
      actorRole: u.role,
      action: 'USER_REGISTERED',
      entityType: 'User',
      entityId: u.id,
      metadata: { role: u.role },
      ipAddress: meta.ipAddress,
    });

    return u;
  });

  const { rawToken, expiresAt } = await createUserSession(user.id, meta);

  const res = created({
    user,
    escrowAvailable: formatUsdFromCents(initialCreditCents),
    redirectTo: roleDashboardPath(user.role),
  });
  attachSessionCookies(res, rawToken, user.role, expiresAt);
  return res;
});
