import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { ok } from '@/lib/server/errors';
import { getRequestMeta, parseJsonBody, withRouteHandler } from '@/lib/server/http';
import { updateUserKycStatus } from '@/lib/server/services/admin.service';

const kycSchema = z.object({
  kycStatus: z.enum(['PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED']),
  isActive: z.boolean().optional(),
});

export const PATCH = withRouteHandler(
  async (req: NextRequest, context: { params: Promise<{ id: string }> }) => {
    const ctx = await requireAuth(req);
    const { id } = await context.params;
    const body = await parseJsonBody(req, kycSchema);
    const { ipAddress } = getRequestMeta(req);

    const updated = await updateUserKycStatus(ctx, {
      targetUserId: id,
      kycStatus: body.kycStatus,
      isActive: body.isActive,
      ipAddress,
    });
    return ok(updated);
  }
);
