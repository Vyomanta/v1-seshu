import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/server/auth';
import { ok } from '@/lib/server/errors';
import { getRequestMeta, withRouteHandler } from '@/lib/server/http';
import { delistCollectorPeerResale } from '@/lib/server/services/customer.service';

export const DELETE = withRouteHandler(
  async (req: NextRequest, context: { params: Promise<{ listingId: string }> }) => {
    const ctx = await requireAuth(req);
    const { listingId } = await context.params;
    const { ipAddress } = getRequestMeta(req);
    const result = await delistCollectorPeerResale(ctx, { listingId, ipAddress });
    return ok(result);
  }
);
