import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/server/auth';
import { ok } from '@/lib/server/errors';
import { withRouteHandler } from '@/lib/server/http';
import { getTraderOverview } from '@/lib/server/services/wholesale.service';

export const GET = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  const data = await getTraderOverview(ctx);
  return ok(data);
});
