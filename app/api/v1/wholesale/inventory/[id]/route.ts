import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { Errors, ok } from '@/lib/server/errors';
import { parseUsdToCents } from '@/lib/server/format';
import { getRequestMeta, parseJsonBody, withRouteHandler } from '@/lib/server/http';
import { updateTraderInventoryItem } from '@/lib/server/services/wholesale.service';

const patchSchema = z.object({
  published: z.boolean().optional(),
  askingPrice: z.union([z.number(), z.string()]).optional(),
});

export const PATCH = withRouteHandler(
  async (req: NextRequest, context: { params: Promise<{ id: string }> }) => {
    const ctx = await requireAuth(req);
    const { id } = await context.params;
    const body = await parseJsonBody(req, patchSchema);
    const { ipAddress } = getRequestMeta(req);

    let askingPriceCents: bigint | undefined;
    if (body.askingPrice !== undefined) {
      const parsed = parseUsdToCents(body.askingPrice);
      if (!parsed) throw Errors.validation('Invalid asking price');
      askingPriceCents = parsed;
    }

    const updated = await updateTraderInventoryItem(ctx, id, {
      published: body.published,
      askingPriceCents,
      ipAddress,
    });
    return ok(updated);
  }
);

export const DELETE = withRouteHandler(
  async (req: NextRequest, context: { params: Promise<{ id: string }> }) => {
    const ctx = await requireAuth(req);
    const { id } = await context.params;
    const { ipAddress } = getRequestMeta(req);
    const res = await updateTraderInventoryItem(ctx, id, { remove: true, ipAddress });
    return ok(res);
  }
);
