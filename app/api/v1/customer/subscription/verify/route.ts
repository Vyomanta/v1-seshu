import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuth, requireRole } from '@/lib/server/auth';
import { getRequestMeta, parseJsonBody, withRouteHandler } from '@/lib/server/http';
import { verifyAndActivateSubscription } from '@/lib/server/services/subscription.service';

export const runtime = 'nodejs';

const VerifySchema = z.object({
  razorpayOrderId: z.string().min(6).max(120),
  razorpayPaymentId: z.string().min(6).max(120),
  razorpaySignature: z.string().min(16).max(200),
});

export const POST = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  requireRole(ctx, ['CUSTOMER']);

  const body = await parseJsonBody(req, VerifySchema);
  const { ipAddress } = getRequestMeta(req);
  const status = await verifyAndActivateSubscription(
    ctx,
    {
      razorpayOrderId: String(body.razorpayOrderId),
      razorpayPaymentId: String(body.razorpayPaymentId),
      razorpaySignature: String(body.razorpaySignature),
    },
    ipAddress
  );
  return NextResponse.json({ data: status });
});
