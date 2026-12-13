import { NextRequest } from 'next/server';
import { z } from 'zod';
import {
  attachSessionCookies,
  createUserSession,
  roleDashboardPath,
  verifyPassword,
} from '@/lib/server/auth';
import { writeAuditLog } from '@/lib/server/audit';
import { prisma } from '@/lib/server/db';
import { Errors, ok } from '@/lib/server/errors';
import {
  enforceRateLimit,
  getRequestMeta,
  parseJsonBody,
  withRouteHandler,
} from '@/lib/server/http';

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(1, 'Passkey is required').max(128),
});

export const POST = withRouteHandler(async (req: NextRequest) => {
  const meta = getRequestMeta(req);
  const body = await parseJsonBody(req, loginSchema);

  enforceRateLimit(`login:${meta.ipAddress ?? 'local'}:${body.email}`, 20, 60_000);

  const user = await prisma.user.findUnique({
    where: { email: body.email },
    select: {
      id: true,
      email: true,
      passwordHash: true,
      fullName: true,
      collectorAlias: true,
      role: true,
      kycStatus: true,
      isActive: true,
      organization: {
        select: { id: true, code: true, name: true, type: true, kycStatus: true },
      },
    },
  });

  if (!user) {
    throw Errors.unauthorized('Invalid email or passkey');
  }
  if (!user.isActive) {
    throw Errors.forbidden('This account has been suspended by Master Vault Governance');
  }

  const valid = await verifyPassword(body.password, user.passwordHash);
  if (!valid) {
    throw Errors.unauthorized('Invalid email or passkey');
  }

  const { rawToken, expiresAt } = await createUserSession(user.id, meta);

  await writeAuditLog(prisma, {
    actorUserId: user.id,
    actorRole: user.role,
    action: 'USER_LOGGED_IN',
    entityType: 'User',
    entityId: user.id,
    ipAddress: meta.ipAddress,
  });

  const res = ok({
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      collectorAlias: user.collectorAlias,
      role: user.role,
      kycStatus: user.kycStatus,
      organization: user.organization,
    },
    redirectTo: roleDashboardPath(user.role),
  });

  attachSessionCookies(res, rawToken, user.role, expiresAt);
  return res;
});
