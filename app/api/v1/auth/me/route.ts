import { NextRequest } from 'next/server';
import { requireAuth, roleDashboardPath } from '@/lib/server/auth';
import { prisma } from '@/lib/server/db';
import { ok } from '@/lib/server/errors';
import { formatUsdFromCents } from '@/lib/server/format';
import { withRouteHandler } from '@/lib/server/http';

export const GET = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);

  const [escrow, unreadNotifications] = await Promise.all([
    ctx.role === 'CUSTOMER'
      ? prisma.escrowAccount.findUnique({ where: { userId: ctx.userId } })
      : ctx.organizationId
      ? prisma.escrowAccount.findUnique({ where: { organizationId: ctx.organizationId } })
      : Promise.resolve(null),
    prisma.notification.count({ where: { userId: ctx.userId, isRead: false } }),
  ]);

  return ok({
    user: {
      id: ctx.userId,
      email: ctx.email,
      fullName: ctx.fullName,
      collectorAlias: ctx.collectorAlias,
      role: ctx.role,
      kycStatus: ctx.kycStatus,
      organizationId: ctx.organizationId,
      organizationName: ctx.organizationName,
      organizationCode: ctx.organizationCode,
      organizationType: ctx.organizationType,
    },
    escrow: escrow
      ? {
          availableCents: escrow.availableCents.toString(),
          lockedCents: escrow.lockedCents.toString(),
          availableFormatted: formatUsdFromCents(escrow.availableCents),
          lockedFormatted: formatUsdFromCents(escrow.lockedCents),
        }
      : null,
    unreadNotifications,
    dashboardPath: roleDashboardPath(ctx.role),
  });
});
