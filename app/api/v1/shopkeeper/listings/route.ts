import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { created, Errors } from '@/lib/server/errors';
import { parseDiamondShape, parseUsdToCents } from '@/lib/server/format';
import { getRequestMeta, parseJsonBody, withRouteHandler } from '@/lib/server/http';
import { submitShopkeeperRetailListing } from '@/lib/server/services/shopkeeper.service';

const submitListingSchema = z.object({
  assetId: z.string().min(1).optional(),
  name: z.string().trim().min(2).max(140).optional(),
  category: z.enum(['SOLITAIRE', 'PARCEL', 'RING', 'EARRINGS', 'BRACELET', 'OTHER']).optional(),
  shape: z.string().optional(),
  carats: z.union([z.number(), z.string()]).optional(),
  colorGrade: z.string().trim().min(1).max(60).optional(),
  clarityGrade: z.string().trim().min(1).max(60).optional(),
  colorClarity: z.string().trim().optional(),
  certLab: z.enum(['GIA', 'IGI']).optional(),
  certNumber: z.string().trim().min(3).max(64).optional(),
  cert: z.string().trim().optional(),
  askingPrice: z.union([z.number(), z.string()]),
  boutiqueCost: z.union([z.number(), z.string()]).optional(),
  depositoryId: z.string().optional(),
  symmetry: z.string().max(80).optional(),
  fluorescence: z.string().max(80).optional(),
  description: z.string().max(1000).optional(),
});

export const POST = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  const body = await parseJsonBody(req, submitListingSchema);
  const { ipAddress } = getRequestMeta(req);

  const askingPriceCents = parseUsdToCents(body.askingPrice);
  if (!askingPriceCents) {
    throw Errors.validation('Valid positive asking price is required');
  }

  const boutiqueCostCents = body.boutiqueCost
    ? parseUsdToCents(body.boutiqueCost) ?? undefined
    : undefined;

  let colorGrade = body.colorGrade;
  let clarityGrade = body.clarityGrade;
  if ((!colorGrade || !clarityGrade) && body.colorClarity) {
    const parts = body.colorClarity.split('/').map((s) => s.trim());
    colorGrade = colorGrade ?? parts[0] ?? 'D';
    clarityGrade = clarityGrade ?? parts[1] ?? 'Flawless';
  }

  let certLab = body.certLab ?? 'GIA';
  let certNumber = body.certNumber;
  if (!certNumber && body.cert) {
    const cleanCert = body.cert.trim();
    if (cleanCert.toUpperCase().startsWith('IGI')) certLab = 'IGI';
    certNumber = cleanCert.replace(/^(GIA|IGI)\s*#?\s*/i, '').trim();
  }

  const carats =
    body.carats !== undefined
      ? typeof body.carats === 'number'
        ? body.carats
        : parseFloat(body.carats.replace(/[^0-9.]/g, ''))
      : undefined;

  const shape = body.shape ? parseDiamondShape(body.shape) ?? undefined : undefined;

  const listing = await submitShopkeeperRetailListing(ctx, {
    assetId: body.assetId,
    name: body.name,
    category: body.category,
    shape,
    carats: carats && Number.isFinite(carats) && carats > 0 ? carats : undefined,
    colorGrade,
    clarityGrade,
    certLab,
    certNumber,
    askingPriceCents,
    boutiqueCostCents,
    depositoryId: body.depositoryId,
    symmetry: body.symmetry,
    fluorescence: body.fluorescence,
    description: body.description,
    ipAddress,
  });

  return created(listing);
});
