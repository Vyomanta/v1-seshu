import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import { requireAuth, requireRole } from '@/lib/server/auth';
import { prisma } from '@/lib/server/db';
import { enforceRateLimit, getRequestMeta, withRouteHandler } from '@/lib/server/http';
import { Errors } from '@/lib/server/errors';
import { createMeshyTask, isMeshyConfigured } from '@/lib/bespoke/meshy';
import {
  estimateMainDiamondCarat,
  estimateMetalWeightsGrams,
  RING_SIZE_DIAMETER_MM,
} from '@/lib/bespoke/jewelry-estimates';
import { validateJewelryCustomNote } from '@/lib/bespoke/jewelry-guardrail';
import {
  createCustomerBespokeDesign,
  listCustomerBespokeDesigns,
} from '@/lib/server/services/bespoke.service';

export const runtime = 'nodejs';
export const maxDuration = 60;

export const GET = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  requireRole(ctx, ['CUSTOMER']);
  const designs = await listCustomerBespokeDesigns(ctx);
  return NextResponse.json({ data: { designs } });
});

export const POST = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  requireRole(ctx, ['CUSTOMER']);
  enforceRateLimit(`bespoke-3d:${ctx.userId}`, 10, 60 * 60 * 1000);

  // Persistent PostgreSQL rate limit across Vercel Serverless cold starts (max 10 paid 3D generations / hour)
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const recentCount = await prisma.bespokeDesign.count({
    where: { customerUserId: ctx.userId, createdAt: { gte: oneHourAgo } },
  });
  if (recentCount >= 10) {
    throw Errors.rateLimited('Hourly 3D generation limit reached (10 per hour). Please try again shortly.');
  }

  if (!isMeshyConfigured()) {
    throw Errors.badRequest('3D generation engine (MESHY_API_KEY) is not configured on the server.');
  }

  const form = await req.formData();
  const file = form.get('image');
  if (!(file instanceof File) || file.size === 0 || file.size > 12 * 1024 * 1024) {
    throw Errors.validation('Upload a JPEG, PNG, or WebP jewelry image under 12 MB.');
  }

  const rawCustomNote = String(form.get('customNote') ?? '');
  const guard = await validateJewelryCustomNote(rawCustomNote);
  if (!guard.allowed) {
    throw Errors.validation(guard.reason || 'Only jewelry design notes are allowed.');
  }

  const rawBytes = Buffer.from(await file.arrayBuffer());
  const meta = await sharp(rawBytes, { limitInputPixels: 25_000_000 }).metadata();
  if (!['jpeg', 'png', 'webp'].includes(meta.format ?? '')) {
    throw Errors.validation('Unsupported image format. Use JPEG, PNG, or WebP.');
  }

  const normalizedPng = await sharp(rawBytes, { limitInputPixels: 25_000_000 })
    .rotate()
    .resize(1536, 1536, { fit: 'inside', withoutEnlargement: true })
    .png()
    .toBuffer();

  // Compact preview thumbnail stored in DB so Shopkeepers always see the customer's approved 2D photo
  const thumbPng = await sharp(normalizedPng)
    .resize(480, 480, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 82 })
    .toBuffer();
  const approvedImageBase64 = `data:image/jpeg;base64,${thumbPng.toString('base64')}`;

  const taskId = await createMeshyTask(normalizedPng);

  const ringSize = String(form.get('ringSize') ?? 'US 7 (17.3 mm)');
  const ringDiameterMm = RING_SIZE_DIAMETER_MM[ringSize] ?? 17.35;
  const mainShape = String(form.get('mainShape') ?? 'Keep Original');
  const mainSize = String(form.get('mainSize') ?? 'Keep Original');
  const mainColor = String(form.get('mainColor') ?? 'Keep Original');
  const sideShape = String(form.get('sideShape') ?? 'Keep Original');
  const sideSize = String(form.get('sideSize') ?? 'Keep Original');
  const sideColor = String(form.get('sideColor') ?? 'Keep Original');
  const metalAlloy = String(form.get('metal') ?? 'Keep Original');
  const title =
    String(form.get('title') ?? '').trim() ||
    (file.name ? file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ') : 'Bespoke Jewelry Design');

  const caratEst = estimateMainDiamondCarat(mainShape, mainSize);
  const goldEst = estimateMetalWeightsGrams(0.34);

  const { ipAddress } = getRequestMeta(req);
  const design = await createCustomerBespokeDesign(
    ctx,
    {
      title,
      meshyTaskId: taskId,
      approvedImageBase64,
      ringSize,
      ringDiameterMm,
      mainShape,
      mainSize,
      mainColor,
      sideShape,
      sideSize,
      sideColor,
      metalAlloy,
      customNote: guard.sanitizedNote,
      estimatedMainCarats: caratEst.carats,
      estimatedGold14kG: goldEst.g14k,
      estimatedGold18kG: goldEst.g18k,
    },
    ipAddress,
  );

  return NextResponse.json({ data: { design } }, { status: 201 });
});
