import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, requireRole } from '@/lib/server/auth';
import { withRouteHandler } from '@/lib/server/http';
import { listBoutiqueBespokeRequests } from '@/lib/server/services/bespoke.service';

export const runtime = 'nodejs';

export const GET = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  requireRole(ctx, ['SHOPKEEPER']);
  const requests = await listBoutiqueBespokeRequests(ctx);
  return NextResponse.json({ data: { requests } });
});
