import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { ok } from '@/lib/server/errors';
import { getRequestMeta, parseJsonBody, withRouteHandler } from '@/lib/server/http';
import { rejectRetailListing } from '@/lib/server/services/marketplace.service';

const rejectSchema = z.object({
  reason: z.string().trim().min(3, 'Rejection reason is required').max(500),
});

export const POST = withRouteHandler(
  async (req: NextRequest, context: { params: Promise<{ listingId: string }> }) => {
    const ctx = await requireAuth(req);
    const { listingId } = await context.params;
    const body = await parseJsonBody(req, rejectSchema);
    const { ipAddress } = getRequestMeta(req);

    const listing = await rejectRetailListing(ctx, {
      listingId,
      reason: body.reason,
      ipAddress,
    });
    return ok(listing);
  }
);
