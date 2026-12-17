import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuth, requireRole } from '@/lib/server/auth';
import { enforceRateLimit, parseJsonBody, withRouteHandler } from '@/lib/server/http';
import { Errors } from '@/lib/server/errors';
import { validateFluxTunnelUrl } from '@/lib/bespoke/flux-url';

export const runtime = 'nodejs';

const HealthSchema = z.object({
  url: z.string().min(10).max(300),
});

export const POST = withRouteHandler(async (req: NextRequest) => {
  const ctx = await requireAuth(req);
  requireRole(ctx, ['CUSTOMER']);
  enforceRateLimit(`flux-health:${ctx.userId}`, 30, 5 * 60 * 1000);

  const body = await parseJsonBody(req, HealthSchema);
  const safeUrl = validateFluxTunnelUrl(body.url);
  if (!safeUrl) {
    throw Errors.validation(
      'Enter a valid HTTPS tunnel URL (e.g. https://xxxx.trycloudflare.com).'
    );
  }

  try {
    const res = await fetch(`${safeUrl}/health`, {
      method: 'GET',
      cache: 'no-store',
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) {
      return NextResponse.json(
        {
          data: {
            connected: false,
            error: `GPU server returned HTTP ${res.status}. Make sure the Colab cell is running.`,
          },
        },
        { status: 200 }
      );
    }
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; model?: string };
    return NextResponse.json({
      data: {
        connected: Boolean(json.ok ?? true),
        url: safeUrl,
        model: typeof json.model === 'string' ? json.model : 'FLUX.1-Kontext',
      },
    });
  } catch {
    return NextResponse.json(
      {
        data: {
          connected: false,
          error: 'Unable to reach Colab GPU tunnel. Check that the Colab cell is active.',
        },
      },
      { status: 200 }
    );
  }
});
