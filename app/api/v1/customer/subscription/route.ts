import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, requireRole } from '@/lib/server/auth';
import { withRouteHandler } from '@/lib/server/http';
import { getCustomerSubscriptionStatus } from '@/lib/server/services/subscription.service';

export const runtime = 'nodejs';

export const GET = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  requireRole(ctx, ['CUSTOMER']);
  const status = await getCustomerSubscriptionStatus(ctx.userId);
  return NextResponse.json({ data: status });
});
