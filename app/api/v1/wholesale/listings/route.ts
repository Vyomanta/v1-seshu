import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/server/auth';
import { ok } from '@/lib/server/errors';
import { parseDiamondShape } from '@/lib/server/format';
import { withRouteHandler } from '@/lib/server/http';
import { listWholesaleExchangeListings } from '@/lib/server/services/wholesale.service';

export const GET = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  const sp = req.nextUrl.searchParams;
  const shapeParam = sp.get('shape');
  const shape = shapeParam && shapeParam !== 'All' ? parseDiamondShape(shapeParam) ?? undefined : undefined;
  const items = await listWholesaleExchangeListings(ctx, {
    shape,
    search: sp.get('search') ?? undefined,
  });
  return ok(items);
});
