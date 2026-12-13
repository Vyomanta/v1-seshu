import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { created, Errors, ok } from '@/lib/server/errors';
import { parseDiamondShape, parseUsdToCents } from '@/lib/server/format';
import { getRequestMeta, parseJsonBody, withRouteHandler } from '@/lib/server/http';
import {
  createTraderInventoryItem,
  listTraderInventory,
} from '@/lib/server/services/wholesale.service';

const createInventorySchema = z.object({
  name: z.string().trim().min(2).max(140),
  category: z.enum(['SOLITAIRE', 'PARCEL', 'RING', 'EARRINGS', 'BRACELET', 'OTHER']).default('SOLITAIRE'),
  shape: z.string().min(1),
  carats: z.union([z.number(), z.string()]),
  colorGrade: z.string().trim().min(1).max(60),
  clarityGrade: z.string().trim().min(1).max(60),
  certLab: z.enum(['GIA', 'IGI']).optional(),
  certNumber: z.string().trim().optional(),
  cert: z.string().trim().optional(),
  askingPrice: z.union([z.number(), z.string()]),
  rapaportSpreadBps: z.number().int().optional(),
  published: z.boolean().optional(),
  depositoryId: z.string().optional(),
  description: z.string().max(1000).optional(),
});

export const GET = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  const items = await listTraderInventory(ctx);
  return ok(items);
});

export const POST = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  const body = await parseJsonBody(req, createInventorySchema);
  const { ipAddress } = getRequestMeta(req);

  const shape = parseDiamondShape(body.shape);
  if (!shape) throw Errors.validation('Unsupported diamond cut/shape');

  const carats =
    typeof body.carats === 'number'
      ? body.carats
      : parseFloat(body.carats.replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(carats) || carats <= 0) {
    throw Errors.validation('Valid positive carat weight is required');
  }

  const askingPriceCents = parseUsdToCents(body.askingPrice);
  if (!askingPriceCents) {
    throw Errors.validation('Valid positive wholesale asking price is required');
  }

  let certLab = body.certLab ?? 'GIA';
  let certNumber = body.certNumber;
  if (!certNumber && body.cert) {
    const clean = body.cert.trim();
    if (clean.toUpperCase().startsWith('IGI')) certLab = 'IGI';
    certNumber = clean.replace(/^(GIA|IGI)\s*#?\s*/i, '').trim();
  }
  if (!certNumber) {
    certNumber = `${Math.floor(100000000 + Math.random() * 899999999)}`;
  }

  const item = await createTraderInventoryItem(ctx, {
    name: body.name,
    category: body.category,
    shape,
    carats,
    colorGrade: body.colorGrade,
    clarityGrade: body.clarityGrade,
    certLab,
    certNumber,
    askingPriceCents,
    rapaportSpreadBps: body.rapaportSpreadBps,
    published: body.published,
    depositoryId: body.depositoryId,
    description: body.description,
    ipAddress,
  });

  return created(item);
});
