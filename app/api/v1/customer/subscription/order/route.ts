import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuth, requireRole } from '@/lib/server/auth';
import { enforceRateLimit, getRequestMeta, parseJsonBody, withRouteHandler } from '@/lib/server/http';
import { createRazorpaySubscriptionOrder } from '@/lib/server/services/subscription.service';

export const runtime = 'nodejs';

const OrderSchema = z.object({
  plan: z.enum(['MONTHLY', 'ANNUAL']),
});

export const POST = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  requireRole(ctx, ['CUSTOMER']);
  enforceRateLimit(`sub-order:${ctx.userId}`, 15, 10 * 60 * 1000);

  const body = await parseJsonBody(req, OrderSchema);
  const { ipAddress } = getRequestMeta(req);
  const order = await createRazorpaySubscriptionOrder(ctx, body.plan, ipAddress);
  return NextResponse.json({ data: order }, { status: 201 });
});
