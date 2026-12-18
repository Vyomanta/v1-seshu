import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuth, requireRole } from '@/lib/server/auth';
import { enforceRateLimit, parseJsonBody, withRouteHandler } from '@/lib/server/http';
import {
  mergeVisionWith3DScale,
  type VisionDetectedStoneGroup,
} from '@/lib/bespoke/gem-bom';

export const runtime = 'nodejs';
export const maxDuration = 30;

const AnalyzeStonesSchema = z.object({
  imageDataUrl: z.string().min(40).max(8_000_000),
  overallDimensionsMm: z.object({
    widthMm: z.number().positive().max(300),
    heightMm: z.number().positive().max(300),
    depthMm: z.number().positive().max(300),
    maxSpanMm: z.number().positive().max(300),
  }),
  metalVolumeCm3: z.number().positive().max(25),
  geminiApiKey: z.string().max(200).optional(),
});

const VisionGroupSchema = z.object({
  role: z.enum(['center', 'accent', 'melee']),
  shape: z.string().min(1).max(40),
  stoneType: z.string().min(1).max(40),
  count: z.number().int().min(1).max(200),
  relativeSizeFraction: z.number().min(0.02).max(0.6),
  aspectRatio: z.number().min(1.0).max(2.5).optional(),
});

const VisionResponseSchema = z.object({
  stones: z.array(VisionGroupSchema).min(1).max(20),
});

export const POST = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  requireRole(ctx, ['CUSTOMER', 'SHOPKEEPER']);
  enforceRateLimit(`bespoke-stone-vision:${ctx.userId}`, 30, 10 * 60 * 1000);

  const body = await parseJsonBody(req, AnalyzeStonesSchema);
  const apiKey = body.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey) {
    return NextResponse.json({ data: { visionBom: null, reason: 'no_api_key' } });
  }

  const m = body.imageDataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) {
    return NextResponse.json({ data: { visionBom: null, reason: 'invalid_image_data_url' } });
  }
  const mimeType = m[1]!;
  const b64 = m[2]!;

  const models = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
  let lastReason = 'upstream_error';

  for (const model of models) {
    try {
      const res = await fetch('https://generativelanguage.googleapis.com/v1/interactions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          model,
          store: false,
          input: [
            {
              type: 'image',
              mime_type: mimeType,
              data: b64,
            },
            {
              type: 'text',
              text:
                `You are a master GIA gemologist & MatrixGold CAD technician. Count EVERY visible gemstone/diamond on this fine jewelry piece with extreme precision.\n` +
                `Return ONLY valid JSON matching: {"stones":[{"role":"center"|"accent"|"melee","shape":"Round"|"Princess (Square)"|"Oval"|"Emerald"|"Pear"|"Marquise"|"Cushion"|"Heart"|"Trillion","stoneType":"Diamond"|"Emerald"|"Ruby"|"Sapphire"|"Pink Diamond"|"Yellow Diamond","count":<exact integer count>,"relativeSizeFraction":<stone diameter divided by overall piece span, e.g. 0.09 for a 2mm stone on a 22mm ring, 0.30 for a 6.5mm center stone>,"aspectRatio":<length/width >= 1.0>}]}.\n` +
                `Group graduated melee stones into separate entries by size if visibly graduated. Do NOT include any markdown or text outside the JSON.`,
            },
          ],
        }),
        signal: AbortSignal.timeout(20_000),
      });

      if (!res.ok) {
        lastReason = `upstream_${model}_${res.status}`;
        continue;
      }

      const payload = (await res.json()) as {
        output_text?: string;
        outputs?: Array<{ text?: string }>;
      };
      const rawText = payload.output_text ?? payload.outputs?.map(o => o.text ?? '').join(' ') ?? '';
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        lastReason = 'unparseable_json';
        continue;
      }

      const parsed = VisionResponseSchema.safeParse(JSON.parse(jsonMatch[0]));
      if (!parsed.success) {
        lastReason = 'schema_mismatch';
        continue;
      }

      const visionBom = mergeVisionWith3DScale({
        groups: parsed.data.stones as VisionDetectedStoneGroup[],
        overallDimensionsMm: {
          widthMm: Number(body.overallDimensionsMm.widthMm),
          heightMm: Number(body.overallDimensionsMm.heightMm),
          depthMm: Number(body.overallDimensionsMm.depthMm),
          maxSpanMm: Number(body.overallDimensionsMm.maxSpanMm),
        },
        metalVolumeCm3: Number(body.metalVolumeCm3),
      });

      return NextResponse.json({ data: { visionBom, model } });
    } catch {
      lastReason = 'network_error';
    }
  }

  return NextResponse.json({ data: { visionBom: null, reason: lastReason } });
});
