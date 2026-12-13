import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/server/auth';
import { ok } from '@/lib/server/errors';
import { getRequestMeta, withRouteHandler } from '@/lib/server/http';
import { approveRetailListing } from '@/lib/server/services/marketplace.service';

export const POST = withRouteHandler(
  async (req: NextRequest, context: { params: Promise<{ listingId: string }> }) => {
    const ctx = await requireAuth(req);
    const { listingId } = await context.params;
    const { ipAddress } = getRequestMeta(req);
    const listing = await approveRetailListing(ctx, { listingId, ipAddress });
    return ok(listing);
  }
);
