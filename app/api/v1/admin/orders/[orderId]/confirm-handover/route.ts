import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/server/auth';
import { ok } from '@/lib/server/errors';
import { getRequestMeta, withRouteHandler } from '@/lib/server/http';
import { confirmRetailOrderVaultHandover } from '@/lib/server/services/admin.service';

export const POST = withRouteHandler(
  async (req: NextRequest, context: { params: Promise<{ orderId: string }> }) => {
    const ctx = await requireAuth(req);
    const { orderId } = await context.params;
    const { ipAddress } = getRequestMeta(req);
    const order = await confirmRetailOrderVaultHandover(ctx, { orderId, ipAddress });
    return ok(order);
  }
);
