import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { ok } from '@/lib/server/errors';
import {
  getIdempotencyKey,
  getRequestMeta,
  withRouteHandler,
} from '@/lib/server/http';
import { cancelCustomerOrder } from '@/lib/server/services/customer.service';

const cancelSchema = z
  .object({
    reason: z.string().trim().max(400).optional(),
  })
  .optional();

export const POST = withRouteHandler(
  async (req: NextRequest, context: { params: Promise<{ id: string }> }) => {
    const ctx = await requireAuth(req);
    const { id } = await context.params;
    const idempotencyKey = getIdempotencyKey(req, `cancel-${id}`);
    const { ipAddress } = getRequestMeta(req);

    let reason: string | undefined;
    try {
      const parsed = cancelSchema.parse(await req.json());
      reason = parsed?.reason;
    } catch {
      // Allow empty body on cancel POST
    }

    const order = await cancelCustomerOrder(ctx, {
      orderId: id,
      reason,
      idempotencyKey,
      ipAddress,
    });
    return ok(order);
  }
);
