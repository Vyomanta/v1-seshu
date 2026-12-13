import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/server/auth';
import { created } from '@/lib/server/errors';
import { getIdempotencyKey, getRequestMeta, withRouteHandler } from '@/lib/server/http';
import { executeBoutiqueBuyback } from '@/lib/server/services/customer.service';

export const POST = withRouteHandler(
  async (req: NextRequest, context: { params: Promise<{ assetId: string }> }) => {
    const ctx = await requireAuth(req);
    const { assetId } = await context.params;
    const idempotencyKey = getIdempotencyKey(req, `buyback-${assetId}`);
    const { ipAddress } = getRequestMeta(req);

    const record = await executeBoutiqueBuyback(ctx, {
      assetId,
      idempotencyKey,
      ipAddress,
    });
    return created(record);
  }
);
