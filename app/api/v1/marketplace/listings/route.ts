import { NextRequest } from 'next/server';
import { RetailSellerChannel } from '@prisma/client';
import { requireAuth } from '@/lib/server/auth';
import { ok } from '@/lib/server/errors';
import { parseDiamondShape } from '@/lib/server/format';
import { withRouteHandler } from '@/lib/server/http';
import { listApprovedMarketplaceListings } from '@/lib/server/services/marketplace.service';

export const GET = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  const sp = req.nextUrl.searchParams;

  const shapeParam = sp.get('shape');
  const shape = shapeParam && shapeParam !== 'All' ? parseDiamondShape(shapeParam) ?? undefined : undefined;

  const channelParam = sp.get('channel');
  let channel: RetailSellerChannel | undefined;
  if (channelParam === 'maisons' || channelParam === 'BOUTIQUE_PRIMARY') {
    channel = 'BOUTIQUE_PRIMARY';
  } else if (channelParam === 'collector' || channelParam === 'COLLECTOR_RESALE') {
    channel = 'COLLECTOR_RESALE';
  }

  const sortParam = sp.get('sort');
  const sort =
    sortParam === 'price_asc' || sortParam === 'carats_desc' ? sortParam : 'price_desc';

  const result = await listApprovedMarketplaceListings(ctx, {
    shape,
    channel,
    search: sp.get('search') ?? undefined,
    sort,
    cursor: sp.get('cursor') ?? undefined,
    limit: sp.get('limit') ? Number(sp.get('limit')) : 50,
  });

  return ok(result.items, result.meta);
});
