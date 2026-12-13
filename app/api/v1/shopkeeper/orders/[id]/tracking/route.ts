import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { ok } from '@/lib/server/errors';
import { getRequestMeta, parseJsonBody, withRouteHandler } from '@/lib/server/http';
import { advanceShopkeeperOrderTracking } from '@/lib/server/services/shopkeeper.service';

const trackingSchema = z.object({
  stage: z.enum(['VAULT_VERIFICATION', 'SHIPPED_ARMORED', 'OUT_FOR_DELIVERY']),
  description: z.string().trim().max(500).optional(),
});

export const PATCH = withRouteHandler(
  async (req: NextRequest, context: { params: Promise<{ id: string }> }) => {
    const ctx = await requireAuth(req);
    const { id } = await context.params;
    const body = await parseJsonBody(req, trackingSchema);
    const { ipAddress } = getRequestMeta(req);

    const updated = await advanceShopkeeperOrderTracking(ctx, {
      orderId: id,
      stage: body.stage,
      description: body.description,
      ipAddress,
    });

    return ok(updated);
  }
);
