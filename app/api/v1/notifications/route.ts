import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/server/auth';
import { prisma } from '@/lib/server/db';
import { ok } from '@/lib/server/errors';
import { formatDateShort } from '@/lib/server/format';
import { withRouteHandler } from '@/lib/server/http';

export const GET = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  const category = req.nextUrl.searchParams.get('category');

  const rows = await prisma.notification.findMany({
    where: {
      userId: ctx.userId,
      ...(category && category !== 'all' ? { category: category.toUpperCase() } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  const unreadCount = rows.filter((n) => !n.isRead).length;

  return ok(
    rows.map((n) => ({
      id: n.id,
      category: n.category,
      type:
        n.category === 'MESSAGE'
          ? 'message'
          : n.category === 'VAULT'
          ? 'vault'
          : 'order',
      title: n.title,
      description: n.description,
      actionPath: n.actionPath,
      unread: !n.isRead,
      timestamp: formatDateShort(n.createdAt),
      createdAt: n.createdAt.toISOString(),
    })),
    { unreadCount }
  );
});
