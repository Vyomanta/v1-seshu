import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/server/auth';
import { ok } from '@/lib/server/errors';
import { withRouteHandler } from '@/lib/server/http';
import { getCustomerEarnings } from '@/lib/server/services/customer.service';

export const GET = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  const sp = req.nextUrl.searchParams;
  const tf = sp.get('timeframe');
  const timeframe =
    tf === 'day' || tf === 'week' || tf === 'month' || tf === 'custom' ? tf : 'month';
  const startDate = sp.get('start') ? new Date(sp.get('start')!) : undefined;
  const endDate = sp.get('end') ? new Date(sp.get('end')!) : undefined;

  const data = await getCustomerEarnings(
    ctx,
    timeframe,
    startDate && !Number.isNaN(startDate.getTime()) ? startDate : undefined,
    endDate && !Number.isNaN(endDate.getTime()) ? endDate : undefined
  );
  return ok(data);
});
