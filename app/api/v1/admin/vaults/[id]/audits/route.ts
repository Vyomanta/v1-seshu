import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { created, Errors } from '@/lib/server/errors';
import { parseUsdToCents } from '@/lib/server/format';
import { getRequestMeta, parseJsonBody, withRouteHandler } from '@/lib/server/http';
import { recordVaultAudit } from '@/lib/server/services/admin.service';

const auditSchema = z.object({
  auditorFirm: z.string().trim().min(2).max(120),
  verifiedStones: z.number().int().positive(),
  verifiedCarats: z.number().positive(),
  reserveValue: z.union([z.number(), z.string()]),
  assuranceStandard: z.string().max(80).optional(),
});

export const POST = withRouteHandler(
  async (req: NextRequest, context: { params: Promise<{ id: string }> }) => {
    const ctx = await requireAuth(req);
    const { id } = await context.params;
    const body = await parseJsonBody(req, auditSchema);
    const { ipAddress } = getRequestMeta(req);

    const reserveValueCents = parseUsdToCents(body.reserveValue);
    if (!reserveValueCents) {
      throw Errors.validation('Valid positive reserve valuation is required');
    }

    const audit = await recordVaultAudit(ctx, {
      depositoryId: id,
      auditorFirm: body.auditorFirm,
      verifiedStones: body.verifiedStones,
      verifiedCarats: body.verifiedCarats,
      reserveValueCents,
      assuranceStandard: body.assuranceStandard,
      ipAddress,
    });
    return created(audit);
  }
);
