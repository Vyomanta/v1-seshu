import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { created, ok } from '@/lib/server/errors';
import { getRequestMeta, parseJsonBody, withRouteHandler } from '@/lib/server/http';
import { getChatThreadMessages, sendChatMessage } from '@/lib/server/services/chat.service';

const messageSchema = z.object({
  body: z.string().trim().min(1, 'Message cannot be empty').max(2000),
});

export const GET = withRouteHandler(
  async (req: NextRequest, context: { params: Promise<{ id: string }> }) => {
    const ctx = await requireAuth(req);
    const { id } = await context.params;
    const { ipAddress } = getRequestMeta(req);
    const data = await getChatThreadMessages(ctx, id, ipAddress);
    return ok(data);
  }
);

export const POST = withRouteHandler(
  async (req: NextRequest, context: { params: Promise<{ id: string }> }) => {
    const ctx = await requireAuth(req);
    const { id } = await context.params;
    const body = await parseJsonBody(req, messageSchema);
    const msg = await sendChatMessage(ctx, { threadId: id, body: body.body });
    return created(msg);
  }
);
