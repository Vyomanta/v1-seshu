import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { created, Errors, ok } from '@/lib/server/errors';
import { parseUsdToCents } from '@/lib/server/format';
import { parseJsonBody, withRouteHandler } from '@/lib/server/http';
import {
  createWholesaleTradeRequest,
  listWholesaleTradeRequests,
} from '@/lib/server/services/wholesale.service';

const reqSchema = z.object({
  specification: z.string().trim().min(5).max(1000),
  budgetCap: z.union([z.number(), z.string()]),
  targetTraderOrgId: z.string().optional(),
});

export const GET = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  const items = await listWholesaleTradeRequests(ctx);
  return ok(items);
});

export const POST = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  const body = await parseJsonBody(req, reqSchema);
  const budgetCapCents = parseUsdToCents(body.budgetCap);
  if (!budgetCapCents) throw Errors.validation('Valid positive budget cap is required');

  const item = await createWholesaleTradeRequest(ctx, {
    specification: body.specification,
    budgetCapCents,
    targetTraderOrgId: body.targetTraderOrgId,
  });
  return created(item);
});
