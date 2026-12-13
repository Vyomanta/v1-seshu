import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { created, Errors } from '@/lib/server/errors';
import { parseUsdToCents } from '@/lib/server/format';
import { getRequestMeta, parseJsonBody, withRouteHandler } from '@/lib/server/http';
import { placeWholesaleBid } from '@/lib/server/services/wholesale.service';

const bidSchema = z.object({
  offeredPrice: z.union([z.number(), z.string()]),
  note: z.string().trim().max(500).optional(),
});

export const POST = withRouteHandler(
  async (req: NextRequest, context: { params: Promise<{ id: string }> }) => {
    const ctx = await requireAuth(req);
    const { id } = await context.params;
    const body = await parseJsonBody(req, bidSchema);
    const { ipAddress } = getRequestMeta(req);

    const offeredPriceCents = parseUsdToCents(body.offeredPrice);
    if (!offeredPriceCents) {
      throw Errors.validation('Valid positive bid offer is required');
    }

    const bid = await placeWholesaleBid(ctx, {
      listingId: id,
      offeredPriceCents,
      note: body.note,
      ipAddress,
    });
    return created(bid);
  }
);
