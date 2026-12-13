import { NextRequest, NextResponse } from 'next/server';
import { ZodSchema } from 'zod';
import { Errors, toErrorResponse } from './errors';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Verifies same-origin requests on mutating HTTP methods (defense-in-depth alongside SameSite=Lax cookies).
 */
export function assertSameOrigin(req: NextRequest): void {
  if (!MUTATING_METHODS.has(req.method.toUpperCase())) return;

  const origin = req.headers.get('origin');
  // Non-browser API clients (curl, server-to-server, tests) may omit Origin
  if (!origin) return;

  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  if (!host) return;

  try {
    const originHost = new URL(origin).host;
    if (originHost !== host) {
      throw Errors.csrf('Cross-origin mutating request rejected');
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AppError') throw err;
    throw Errors.csrf('Malformed Origin header');
  }
}

export async function parseJsonBody<T>(req: NextRequest, schema: ZodSchema<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw Errors.badRequest('Request body must be valid JSON');
  }
  return schema.parse(raw);
}

export function getIdempotencyKey(req: NextRequest, fallbackPrefix?: string): string {
  const header = req.headers.get('idempotency-key')?.trim();
  if (header) {
    if (header.length < 8 || header.length > 128) {
      throw Errors.validation('Idempotency-Key must be between 8 and 128 characters');
    }
    return header;
  }
  if (fallbackPrefix) {
    return `${fallbackPrefix}-${crypto.randomUUID()}`;
  }
  throw Errors.validation('Missing required Idempotency-Key header');
}

export function getRequestMeta(req: NextRequest): { ipAddress: string | null; userAgent: string | null } {
  const forwarded = req.headers.get('x-forwarded-for');
  const ipAddress = forwarded ? forwarded.split(',')[0]?.trim() ?? null : req.headers.get('x-real-ip');
  const userAgent = req.headers.get('user-agent');
  return { ipAddress, userAgent };
}

// Simple in-memory sliding-window rate limiter for auth endpoints (replace with Redis in multi-node prod)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function enforceRateLimit(key: string, limit: number, windowMs: number): void {
  const now = Date.now();
  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  if (existing.count >= limit) {
    throw Errors.rateLimited();
  }
  existing.count += 1;
}

export function resetRateLimitsForTests(): void {
  rateBuckets.clear();
}

/**
 * Uniform route handler wrapper with CSRF check and structured error conversion.
 */
export function withRouteHandler<TContext = unknown>(
  handler: (req: NextRequest, context: TContext) => Promise<NextResponse>
) {
  return async (req: NextRequest, context: TContext): Promise<NextResponse> => {
    try {
      assertSameOrigin(req);
      return await handler(req, context);
    } catch (err) {
      return toErrorResponse(err);
    }
  };
}
