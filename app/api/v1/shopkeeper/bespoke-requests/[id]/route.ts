import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { BespokeDesignStatus } from '@prisma/client';
import { requireAuth, requireRole } from '@/lib/server/auth';
import { getRequestMeta, parseJsonBody, withRouteHandler } from '@/lib/server/http';
import { updateBoutiqueBespokeRequest } from '@/lib/server/services/bespoke.service';

export const runtime = 'nodejs';

const PatchSchema = z.object({
  status: z
    .enum(['SUBMITTED_TO_BOUTIQUE', 'QUOTED', 'IN_CAD_PRODUCTION', 'COMPLETED', 'CANCELLED'])
    .optional(),
  quotePriceUsd: z.number().positive().max(10_000_000).nullable().optional(),
  estimatedLeadDays: z.number().int().min(1).max(180).nullable().optional(),
  shopkeeperNotes: z.string().max(1000).nullable().optional(),
});

export const PATCH = withRouteHandler<{ params: Promise<{ id: string }> }>(
  async (req: NextRequest, context) => {
    const ctx = await requireAuth(req);
    requireRole(ctx, ['SHOPKEEPER']);
    const { id } = await context.params;
    const body = await parseJsonBody(req, PatchSchema);
    const { ipAddress } = getRequestMeta(req);

    const design = await updateBoutiqueBespokeRequest(
      ctx,
      id,
      {
        status: body.status as BespokeDesignStatus | undefined,
        quotePriceUsd: body.quotePriceUsd,
        estimatedLeadDays: body.estimatedLeadDays,
        shopkeeperNotes: body.shopkeeperNotes,
      },
      ipAddress,
    );

    return NextResponse.json({ data: { design } });
  },
);
