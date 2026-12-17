import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import { requireAuth, requireRole } from '@/lib/server/auth';
import { enforceRateLimit, withRouteHandler } from '@/lib/server/http';
import { Errors } from '@/lib/server/errors';
import { validateJewelryCustomNote } from '@/lib/bespoke/jewelry-guardrail';
import { validateFluxTunnelUrl } from '@/lib/bespoke/flux-url';

export const runtime = 'nodejs';
export const maxDuration = 120;

const MAIN_SIZE_VISUAL_CUES: Record<string, string> = {
  '0.5 ct (~5.1 mm)': 'petite dainty small 0.5 carat (visibly smaller and more delicate relative to the ring band)',
  '1.0 ct (~6.5 mm)': 'classic balanced medium 1.0 carat',
  '1.5 ct (~7.4 mm)': 'prominent generously sized 1.5 carat (moderately larger than standard)',
  '2.0 ct (~8.1 mm)': 'large bold 2.0 carat statement (visibly larger and wider across the top of the band)',
  '3.0 ct (~9.3 mm)': 'oversized dramatic 3.0 carat high-jewelry statement (dramatically larger, dominating the crown of the ring)',
};

function buildJewelryKontextPrompt(params: {
  mainShape: string;
  mainSize: string;
  mainColor: string;
  sideShape: string;
  sideSize: string;
  sideColor: string;
  metal: string;
  customNote: string;
}): string {
  const edits: string[] = [];

  const mainParts: string[] = [];
  if (params.mainSize && params.mainSize !== 'Keep Original') {
    mainParts.push(MAIN_SIZE_VISUAL_CUES[params.mainSize] ?? `${params.mainSize.split(' ')[0]} carat`);
  }
  if (params.mainShape && params.mainShape !== 'Keep Original') {
    mainParts.push(`${params.mainShape} cut`);
  }
  if (params.mainColor && params.mainColor !== 'Keep Original') {
    mainParts.push(`${params.mainColor}`);
  }
  if (mainParts.length > 0) {
    const sizeGuard =
      params.mainSize === 'Keep Original'
        ? 'keeping the exact same overall stone size and proportion as the original photo'
        : 'adapting its center prongs and basket cleanly to fit the new size and shape';
    edits.push(
      `Change the main center gemstone to a sparkling faceted ${mainParts.join(' ')} gemstone, ${sizeGuard}`,
    );
  }

  const sideParts: string[] = [];
  if (params.sideShape && params.sideShape !== 'Keep Original') {
    sideParts.push(`${params.sideShape} cut`);
  }
  if (params.sideSize && params.sideSize !== 'Keep Original') {
    sideParts.push(`${params.sideSize.toLowerCase()} size`);
  }
  if (params.sideColor && params.sideColor !== 'Keep Original') {
    sideParts.push(`${params.sideColor}`);
  }
  if (sideParts.length > 0) {
    edits.push(
      `Change all the side pave and halo accent gemstones to neatly set ${sideParts.join(' ')} stones with crisp matching micro-prongs`,
    );
  }

  if (params.metal && params.metal !== 'Keep Original') {
    edits.push(`Change all precious metal surfaces, band, and prongs to mirror-polished ${params.metal}`);
  }

  if (params.customNote.trim()) {
    edits.push(params.customNote.trim());
  }

  if (edits.length === 0) {
    edits.push('Enhance clarity, diamond sparkle, and polished precious metal finish while keeping the exact design');
  }

  return (
    `${edits.join('. ')}. ` +
    `Keep the exact same camera angle, ring orientation, and overall jewelry silhouette. ` +
    `Render as ultra-sharp luxury macro jewelry photography isolated on a clean pure white background with crisp reflections.`
  );
}

export const POST = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  requireRole(ctx, ['CUSTOMER']);
  enforceRateLimit(`bespoke-2d:${ctx.userId}`, 25, 10 * 60 * 1000);

  const form = await req.formData();

  const customFluxRaw = String(form.get('fluxUrl') ?? '').trim();
  const customFluxUrl = customFluxRaw ? validateFluxTunnelUrl(customFluxRaw) : null;
  if (customFluxRaw && !customFluxUrl) {
    throw Errors.validation('Invalid Colab URL. Use an HTTPS *.trycloudflare.com link.');
  }

  const envFluxUrl = process.env.FLUX_KONTEXT_URL?.trim().replace(/\/+$/, '') || null;
  const fluxUrl = customFluxUrl || envFluxUrl;
  if (!fluxUrl) {
    throw Errors.badRequest('Enter your active Colab FLUX URL and click Connect before previewing in 2D.');
  }

  const file = form.get('image');
  if (!(file instanceof File) || file.size === 0 || file.size > 12 * 1024 * 1024) {
    throw Errors.validation('Upload a valid JPEG, PNG, or WebP jewelry image under 12 MB.');
  }

  const rawCustomNote = String(form.get('customNote') ?? '');
  const guard = await validateJewelryCustomNote(rawCustomNote);
  if (!guard.allowed) {
    throw Errors.validation(guard.reason || 'Only jewelry design customizations are allowed.');
  }

  const rawBytes = Buffer.from(await file.arrayBuffer());
  const cleanPng = await sharp(rawBytes, { limitInputPixels: 25_000_000 })
    .rotate()
    .resize(768, 768, { fit: 'inside', withoutEnlargement: true })
    .png()
    .toBuffer();

  const prompt = buildJewelryKontextPrompt({
    mainShape: String(form.get('mainShape') ?? 'Keep Original'),
    mainSize: String(form.get('mainSize') ?? 'Keep Original'),
    mainColor: String(form.get('mainColor') ?? 'Keep Original'),
    sideShape: String(form.get('sideShape') ?? 'Keep Original'),
    sideSize: String(form.get('sideSize') ?? 'Keep Original'),
    sideColor: String(form.get('sideColor') ?? 'Keep Original'),
    metal: String(form.get('metal') ?? 'Keep Original'),
    customNote: guard.sanitizedNote,
  });

  const outForm = new FormData();
  outForm.append('image', new Blob([new Uint8Array(cleanPng)], { type: 'image/png' }), 'input.png');
  outForm.append('prompt', prompt);
  outForm.append('steps', '14');
  outForm.append('guidance', '2.5');

  const res = await fetch(`${fluxUrl}/customize-2d`, {
    method: 'POST',
    body: outForm,
    signal: AbortSignal.timeout(115_000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const isHtmlGateway = /<!doctype html|<html/i.test(errText);
    const cleanMsg = isHtmlGateway
      ? '2D GPU tunnel is offline or expired (502). Paste a fresh Colab link above and click Connect.'
      : `2D editor returned ${res.status}: ${errText.slice(0, 180)}`;
    return NextResponse.json(
      { error: { code: 'UPSTREAM_2D_ERROR', message: cleanMsg } },
      { status: 502 },
    );
  }

  const editedBuf = Buffer.from(await res.arrayBuffer());
  const imageDataUrl = `data:image/png;base64,${editedBuf.toString('base64')}`;
  return NextResponse.json({ data: { imageDataUrl, promptUsed: prompt } });
});
