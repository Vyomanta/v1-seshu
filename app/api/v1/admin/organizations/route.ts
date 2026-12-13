import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { created } from '@/lib/server/errors';
import { parseUsdToCents } from '@/lib/server/format';
import { getRequestMeta, parseJsonBody, withRouteHandler } from '@/lib/server/http';
import { onboardPartnerOrganization } from '@/lib/server/services/admin.service';

const onboardSchema = z.object({
  type: z.enum(['BOUTIQUE', 'TRADING_HOUSE']),
  organizationName: z.string().trim().min(2).max(120),
  location: z.string().trim().min(2).max(120),
  badge: z.string().trim().max(80).optional(),
  directorFullName: z.string().trim().min(2).max(120),
  directorEmail: z.string().trim().email().toLowerCase(),
  directorPassword: z.string().min(8).max(128),
  initialEscrow: z.union([z.number(), z.string()]).optional(),
});

export const POST = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  const body = await parseJsonBody(req, onboardSchema);
  const { ipAddress } = getRequestMeta(req);

  const initialEscrowCents = body.initialEscrow
    ? parseUsdToCents(body.initialEscrow) ?? undefined
    : undefined;

  const result = await onboardPartnerOrganization(ctx, {
    type: body.type!,
    organizationName: body.organizationName!,
    location: body.location!,
    badge: body.badge,
    directorFullName: body.directorFullName!,
    directorEmail: body.directorEmail!,
    directorPassword: body.directorPassword!,
    initialEscrowCents,
    ipAddress,
  });

  return created(result);
});
