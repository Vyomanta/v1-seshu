import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/server/auth';
import { ok } from '@/lib/server/errors';
import { withRouteHandler } from '@/lib/server/http';
import { getCustomerOverview } from '@/lib/server/services/customer.service';

export const GET = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  const data = await getCustomerOverview(ctx);
  return ok(data);
});
