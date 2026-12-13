import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { Errors, ok } from '@/lib/server/errors';
import { parseUsdToCents } from '@/lib/server/format';
import {
  getIdempotencyKey,
  getRequestMeta,
  parseJsonBody,
  withRouteHandler,
} from '@/lib/server/http';
import { respondToWholesaleBid } from '@/lib/server/services/wholesale.service';

const bidActionSchema = z.object({
  action: z.enum(['ACCEPT', 'COUNTER', 'REJECT', 'WITHDRAW', 'ACCEPT_COUNTER']),
  counterPrice: z.union([z.number(), z.string()]).optional(),
  useMemoCredit: z.boolean().optional(),
});

export const PATCH = withRouteHandler(
  async (req: NextRequest, context: { params: Promise<{ id: string }> }) => {
    const ctx = await requireAuth(req);
    const { id } = await context.params;
    const body = await parseJsonBody(req, bidActionSchema);
    const idempotencyKey = getIdempotencyKey(req, `bid-${id}-${body.action}`);
    const { ipAddress } = getRequestMeta(req);

    let counterPriceCents: bigint | undefined;
    if (body.counterPrice !== undefined) {
      const parsed = parseUsdToCents(body.counterPrice);
      if (!parsed) throw Errors.validation('Invalid counteroffer price');
      counterPriceCents = parsed;
    }

    const res = await respondToWholesaleBid(ctx, {
      bidId: id,
      action: body.action,
      counterPriceCents,
      useMemoCredit: body.useMemoCredit,
      idempotencyKey,
      ipAddress,
    });
    return ok(res);
  }
);
