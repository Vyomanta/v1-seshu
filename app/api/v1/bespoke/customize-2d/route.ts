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

function buildTextToJewelryPrompt(params: {
  mainShape: string;
  mainSize: string;
  mainColor: string;
  sideShape: string;
  sideSize: string;
  sideColor: string;
  metal: string;
  customNote: string;
}): string {
  const details: string[] = [];

  const mainParts: string[] = [];
  if (params.mainSize && params.mainSize !== 'Keep Original') {
    mainParts.push(MAIN_SIZE_VISUAL_CUES[params.mainSize] ?? `${params.mainSize.split(' ')[0]} carat`);
  }
  if (params.mainShape && params.mainShape !== 'Keep Original') {
    mainParts.push(`${params.mainShape} cut`);
  }
  if (params.mainColor && params.mainColor !== 'Keep Original') {
    mainParts.push(params.mainColor);
  }
  if (mainParts.length > 0) {
    details.push(`featuring a sparkling faceted ${mainParts.join(' ')} center gemstone`);
  }

  const sideParts: string[] = [];
  if (params.sideShape && params.sideShape !== 'Keep Original') {
    sideParts.push(`${params.sideShape} cut`);
  }
  if (params.sideSize && params.sideSize !== 'Keep Original') {
    sideParts.push(`${params.sideSize.toLowerCase()} size`);
  }
  if (params.sideColor && params.sideColor !== 'Keep Original') {
    sideParts.push(params.sideColor);
  }
  if (sideParts.length > 0) {
    details.push(`accented with ${sideParts.join(' ')} side pave gemstones`);
  }

  if (params.metal && params.metal !== 'Keep Original') {
    details.push(`crafted in mirror-polished ${params.metal}`);
  }

  const subject = params.customNote.trim()
    ? params.customNote.trim()
    : 'luxury diamond solitaire ring';

  const specSuffix = details.length > 0 ? `, ${details.join(', ')}` : '';
  return (
    `Ultra-sharp luxury haute joaillerie studio product photograph of a single fine jewelry piece: ${subject}${specSuffix}. ` +
    `Centered 3/4 hero angle, isolated on a clean pure seamless white background, crisp macro jewelry lighting, realistic faceted diamond fire and precious metal reflections. ` +
    `No hands, no fingers, no people, no text, no watermark.`
  );
}

type GeminiInteractionOutput = {
  type?: string;
  mime_type?: string;
  mimeType?: string;
  data?: string;
};

type GeminiInteractionResponse = {
  output_image?: { data?: string; mime_type?: string; mimeType?: string };
  outputs?: GeminiInteractionOutput[];
  steps?: Array<{ outputs?: GeminiInteractionOutput[]; content?: GeminiInteractionOutput[] }>;
  error?: { message?: string };
};

function extractGeminiImageDataUrl(payload: GeminiInteractionResponse): string | null {
  if (payload.output_image?.data) {
    const mime = payload.output_image.mime_type || payload.output_image.mimeType || 'image/png';
    return `data:${mime};base64,${payload.output_image.data}`;
  }
  const buckets: GeminiInteractionOutput[] = [];
  if (Array.isArray(payload.outputs)) buckets.push(...payload.outputs);
  if (Array.isArray(payload.steps)) {
    for (const s of payload.steps) {
      if (Array.isArray(s.outputs)) buckets.push(...s.outputs);
      if (Array.isArray(s.content)) buckets.push(...s.content);
    }
  }
  for (let i = buckets.length - 1; i >= 0; i--) {
    const item = buckets[i];
    if (item?.type === 'image' && item.data) {
      const mime = item.mime_type || item.mimeType || 'image/png';
      return `data:${mime};base64,${item.data}`;
    }
  }
  return null;
}

async function generateWithGeminiImage(params: {
  apiKey: string;
  prompt: string;
  cleanPng: Buffer | null;
}): Promise<string> {
  const models = ['gemini-nano-banana-2.1', 'gemini-3.1-flash-lite-image'];
  const input = params.cleanPng
    ? [
        {
          type: 'image',
          mime_type: 'image/png',
          data: params.cleanPng.toString('base64'),
        },
        {
          type: 'text',
          text: params.prompt,
        },
      ]
    : params.prompt;

  let lastErr = 'Gemini image generation failed.';
  for (const model of models) {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': params.apiKey,
      },
      body: JSON.stringify({
        model,
        input,
        store: false,
        response_modalities: ['image'],
        response_format: {
          type: 'image',
          aspect_ratio: '1:1',
        },
      }),
      signal: AbortSignal.timeout(95_000),
    });

    const text = await res.text().catch(() => '');
    let parsed: GeminiInteractionResponse = {};
    try {
      parsed = JSON.parse(text) as GeminiInteractionResponse;
    } catch {
      // Non-JSON error
    }

    if (res.ok) {
      const dataUrl = extractGeminiImageDataUrl(parsed);
      if (dataUrl) return dataUrl;
      lastErr = `Gemini (${model}) returned no image output.`;
      continue;
    }

    lastErr = parsed.error?.message
      ? `Gemini (${model}): ${parsed.error.message}`
      : `Gemini (${model}) returned ${res.status}: ${text.slice(0, 180)}`;

    // Don't retry on auth/invalid key errors
    if (res.status === 401 || res.status === 403) {
      throw Errors.badRequest(lastErr);
    }
  }

  throw Errors.badRequest(lastErr);
}

export const POST = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  requireRole(ctx, ['CUSTOMER']);
  enforceRateLimit(`bespoke-2d:${ctx.userId}`, 25, 10 * 60 * 1000);

  const form = await req.formData();
  const requestedEngine = String(form.get('engine') ?? '').trim().toLowerCase();
  const customGeminiKey = String(form.get('geminiApiKey') ?? '').trim();
  const envGeminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  const geminiApiKey = customGeminiKey || envGeminiKey;

  const customFluxRaw = String(form.get('fluxUrl') ?? '').trim();
  const customFluxUrl = customFluxRaw ? validateFluxTunnelUrl(customFluxRaw) : null;
  if (requestedEngine !== 'gemini' && customFluxRaw && !customFluxUrl) {
    throw Errors.validation('Invalid Colab URL. Use an HTTPS *.trycloudflare.com link.');
  }
  const envFluxUrl = process.env.FLUX_KONTEXT_URL?.trim().replace(/\/+$/, '') || null;
  const fluxUrl = customFluxUrl || envFluxUrl;

  const engine: 'gemini' | 'flux' =
    requestedEngine === 'gemini'
      ? 'gemini'
      : requestedEngine === 'flux'
        ? 'flux'
        : geminiApiKey
          ? 'gemini'
          : 'flux';

  if (engine === 'gemini' && !geminiApiKey) {
    throw Errors.badRequest(
      'Enter your Gemini API Key (or set GEMINI_API_KEY in Vercel) to use Gemini Cloud 2D.'
    );
  }
  if (engine === 'flux' && !fluxUrl) {
    throw Errors.badRequest(
      'Enter your active Colab FLUX URL and click Connect — or switch to Gemini Cloud 2D.'
    );
  }

  const rawFile = form.get('image');
  const hasImage = rawFile instanceof File && rawFile.size > 0;
  if (hasImage && rawFile.size > 12 * 1024 * 1024) {
    throw Errors.validation('Uploaded jewelry image must be under 12 MB.');
  }

  const mainShape = String(form.get('mainShape') ?? 'Keep Original');
  const mainSize = String(form.get('mainSize') ?? 'Keep Original');
  const mainColor = String(form.get('mainColor') ?? 'Keep Original');
  const sideShape = String(form.get('sideShape') ?? 'Keep Original');
  const sideSize = String(form.get('sideSize') ?? 'Keep Original');
  const sideColor = String(form.get('sideColor') ?? 'Keep Original');
  const metal = String(form.get('metal') ?? 'Keep Original');
  const rawCustomNote = String(form.get('customNote') ?? '');

  const guard = await validateJewelryCustomNote(rawCustomNote);
  if (!guard.allowed) {
    throw Errors.validation(guard.reason || 'Only jewelry design customizations are allowed.');
  }

  const hasDropdownChoice = [mainShape, mainSize, mainColor, sideShape, sideSize, sideColor, metal].some(
    v => v && v !== 'Keep Original'
  );
  if (!hasImage && !guard.sanitizedNote && !hasDropdownChoice) {
    throw Errors.validation(
      'Upload a jewelry photo or describe a jewelry piece (or pick diamond/metal options) to generate in 2D.'
    );
  }

  const promptParams = {
    mainShape,
    mainSize,
    mainColor,
    sideShape,
    sideSize,
    sideColor,
    metal,
    customNote: guard.sanitizedNote,
  };

  const prompt = hasImage
    ? buildJewelryKontextPrompt(promptParams)
    : buildTextToJewelryPrompt(promptParams);

  const cleanPng = hasImage
    ? await sharp(Buffer.from(await rawFile.arrayBuffer()), { limitInputPixels: 25_000_000 })
        .rotate()
        .resize(768, 768, { fit: 'inside', withoutEnlargement: true })
        .png()
        .toBuffer()
    : null;

  if (engine === 'gemini') {
    const imageDataUrl = await generateWithGeminiImage({
      apiKey: geminiApiKey,
      prompt,
      cleanPng,
    });
    return NextResponse.json({ data: { imageDataUrl, promptUsed: prompt, engine: 'gemini' } });
  }

  const outForm = new FormData();
  if (cleanPng) {
    outForm.append('image', new Blob([new Uint8Array(cleanPng)], { type: 'image/png' }), 'input.png');
    outForm.append('mode', 'img2img');
    outForm.append('steps', '14');
    outForm.append('guidance', '2.5');
  } else {
    outForm.append('mode', 'text2img');
    outForm.append('steps', '18');
    outForm.append('guidance', '3.5');
  }
  outForm.append('prompt', prompt);

  const res = await fetch(`${fluxUrl!}/customize-2d`, {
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
