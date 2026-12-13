import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuth, requireRole } from '@/lib/server/auth';
import { getRequestMeta, parseJsonBody, withRouteHandler } from '@/lib/server/http';
import { submitBespokeDesignToBoutique } from '@/lib/server/services/bespoke.service';

export const runtime = 'nodejs';

const SubmitSchema = z.object({
  shopkeeperOrgId: z.string().min(3).max(64),
});

export const POST = withRouteHandler<{ params: Promise<{ id: string }> }>(
  async (req: NextRequest, context) => {
    const ctx = await requireAuth(req);
    requireRole(ctx, ['CUSTOMER']);
    const { id } = await context.params;
    const body = await parseJsonBody(req, SubmitSchema);
    const { ipAddress } = getRequestMeta(req);

    const design = await submitBespokeDesignToBoutique(ctx, id, body.shopkeeperOrgId, ipAddress);
    return NextResponse.json({ data: { design } });
  },
);
