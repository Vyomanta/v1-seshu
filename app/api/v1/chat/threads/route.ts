import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { created, ok } from '@/lib/server/errors';
import { parseJsonBody, withRouteHandler } from '@/lib/server/http';
import { listChatThreads, openOrGetChatThread } from '@/lib/server/services/chat.service';

const openThreadSchema = z.object({
  type: z.enum(['CONCIERGE_B2C', 'OTC_B2B']),
  shopkeeperOrgId: z.string().optional(),
  customerUserId: z.string().optional(),
  traderOrgId: z.string().optional(),
});

export const GET = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  const threads = await listChatThreads(ctx);
  return ok(threads);
});

export const POST = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  const body = await parseJsonBody(req, openThreadSchema);
  const thread = await openOrGetChatThread(ctx, {
    type: body.type!,
    shopkeeperOrgId: body.shopkeeperOrgId,
    customerUserId: body.customerUserId,
    traderOrgId: body.traderOrgId,
  });
  return created(thread);
});
