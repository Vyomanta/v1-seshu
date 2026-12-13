import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { created } from '@/lib/server/errors';
import {
  getIdempotencyKey,
  getRequestMeta,
  parseJsonBody,
  withRouteHandler,
} from '@/lib/server/http';
import { acquireMarketplaceListing } from '@/lib/server/services/marketplace.service';

const acquireSchema = z.object({
  deliveryPreference: z.enum(['SWISS_FREEPORT_VAULT', 'ARMORED_COURIER', 'vault', 'courier']),
});

export const POST = withRouteHandler(
  async (req: NextRequest, context: { params: Promise<{ id: string }> }) => {
    const ctx = await requireAuth(req);
    const { id } = await context.params;
    const body = await parseJsonBody(req, acquireSchema);
    const idempotencyKey = getIdempotencyKey(req, `acq-${id}`);
    const { ipAddress } = getRequestMeta(req);

    const deliveryPreference =
      body.deliveryPreference === 'courier' || body.deliveryPreference === 'ARMORED_COURIER'
        ? 'ARMORED_COURIER'
        : 'SWISS_FREEPORT_VAULT';

    const order = await acquireMarketplaceListing(ctx, {
      listingId: id,
      deliveryPreference,
      idempotencyKey,
      ipAddress,
    });

    return created(order);
  }
);
