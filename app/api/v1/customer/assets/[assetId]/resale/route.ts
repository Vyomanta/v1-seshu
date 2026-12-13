import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { created, Errors } from '@/lib/server/errors';
import { parseUsdToCents } from '@/lib/server/format';
import { getRequestMeta, parseJsonBody, withRouteHandler } from '@/lib/server/http';
import { submitCollectorPeerResale } from '@/lib/server/services/customer.service';

const resaleSchema = z.object({
  askingPrice: z.union([z.number(), z.string()]),
  sellerNote: z.string().trim().max(1000).optional(),
});

export const POST = withRouteHandler(
  async (req: NextRequest, context: { params: Promise<{ assetId: string }> }) => {
    const ctx = await requireAuth(req);
    const { assetId } = await context.params;
    const body = await parseJsonBody(req, resaleSchema);
    const { ipAddress } = getRequestMeta(req);

    const askingPriceCents = parseUsdToCents(body.askingPrice);
    if (!askingPriceCents) {
      throw Errors.validation('Valid positive asking price is required');
    }

    const listing = await submitCollectorPeerResale(ctx, {
      assetId,
      askingPriceCents,
      sellerNote: body.sellerNote,
      ipAddress,
    });
    return created(listing);
  }
);
