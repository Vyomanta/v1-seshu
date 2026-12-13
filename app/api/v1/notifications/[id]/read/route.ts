import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { prisma } from '@/lib/server/db';
import { Errors, ok } from '@/lib/server/errors';
import { parseJsonBody, withRouteHandler } from '@/lib/server/http';

const readSchema = z.object({
  isRead: z.boolean(),
});

export const PATCH = withRouteHandler(
  async (req: NextRequest, context: { params: Promise<{ id: string }> }) => {
    const ctx = await requireAuth(req);
    const { id } = await context.params;
    const body = await parseJsonBody(req, readSchema);

    const existing = await prisma.notification.findUnique({ where: { id } });
    if (!existing || existing.userId !== ctx.userId) {
      throw Errors.notFound('Notification not found');
    }

    const updated = await prisma.notification.update({
      where: { id },
      data: { isRead: body.isRead },
    });

    return ok({ id: updated.id, isRead: updated.isRead });
  }
);
