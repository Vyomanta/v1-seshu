import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { created, Errors, ok } from '@/lib/server/errors';
import { parseUsdToCents } from '@/lib/server/format';
import { getRequestMeta, parseJsonBody, withRouteHandler } from '@/lib/server/http';
import {
  listMemoCreditLines,
  upsertMemoCreditLine,
} from '@/lib/server/services/wholesale.service';

const memoSchema = z.object({
  shopkeeperOrgId: z.string().min(1),
  creditLimit: z.union([z.number(), z.string()]),
  isActive: z.boolean().optional(),
});

export const GET = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  const lines = await listMemoCreditLines(ctx);
  return ok(lines);
});

export const POST = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  const body = await parseJsonBody(req, memoSchema);
  const { ipAddress } = getRequestMeta(req);
  const creditLimitCents = parseUsdToCents(body.creditLimit);
  if (!creditLimitCents) throw Errors.validation('Valid positive credit limit is required');

  const line = await upsertMemoCreditLine(ctx, {
    shopkeeperOrgId: body.shopkeeperOrgId,
    creditLimitCents,
    isActive: body.isActive,
    ipAddress,
  });
  return created(line);
});
