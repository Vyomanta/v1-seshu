import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { ok } from '@/lib/server/errors';
import { getRequestMeta, parseJsonBody, withRouteHandler } from '@/lib/server/http';
import { updateWholesaleOrderStatus } from '@/lib/server/services/wholesale.service';

const statusSchema = z.object({
  status: z.enum(['DISPATCHED', 'FULFILLED']),
  trackingCode: z.string().trim().max(80).optional(),
});

export const PATCH = withRouteHandler(
  async (req: NextRequest, context: { params: Promise<{ id: string }> }) => {
    const ctx = await requireAuth(req);
    const { id } = await context.params;
    const body = await parseJsonBody(req, statusSchema);
    const { ipAddress } = getRequestMeta(req);

    const updated = await updateWholesaleOrderStatus(ctx, {
      orderId: id,
      nextStatus: body.status,
      trackingCode: body.trackingCode,
      ipAddress,
    });
    return ok(updated);
  }
);
