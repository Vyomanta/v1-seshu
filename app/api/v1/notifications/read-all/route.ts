import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/server/auth';
import { prisma } from '@/lib/server/db';
import { ok } from '@/lib/server/errors';
import { withRouteHandler } from '@/lib/server/http';

export const POST = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  const res = await prisma.notification.updateMany({
    where: { userId: ctx.userId, isRead: false },
    data: { isRead: true },
  });
  return ok({ updatedCount: res.count });
});
