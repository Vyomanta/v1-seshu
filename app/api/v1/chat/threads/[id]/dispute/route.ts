import { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/server/auth';
import { ok } from '@/lib/server/errors';
import { getRequestMeta, withRouteHandler } from '@/lib/server/http';
import { escalateChatThreadDispute } from '@/lib/server/services/chat.service';

export const POST = withRouteHandler(
  async (req: NextRequest, context: { params: Promise<{ id: string }> }) => {
    const ctx = await requireAuth(req);
    const { id } = await context.params;
    const { ipAddress } = getRequestMeta(req);
    const result = await escalateChatThreadDispute(ctx, { threadId: id, ipAddress });
    return ok(result);
  }
);
