import { describe, expect, it, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import {
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from '@/lib/server/auth';
import {
  assertSameOrigin,
  enforceRateLimit,
  resetRateLimitsForTests,
} from '@/lib/server/http';
import {
  formatUsdFromCents,
  parseDiamondShape,
  parseUsdToCents,
} from '@/lib/server/format';

describe('Authentication, CSRF, Rate Limiting & Money Math', () => {
  beforeEach(() => {
    resetRateLimitsForTests();
  });

  it('hashes and verifies passwords safely with bcrypt and hashes session tokens with SHA-256', async () => {
    const hash = await hashPassword('SwissVaultPass#2026');
    expect(hash).not.toContain('SwissVaultPass#2026');
    expect(await verifyPassword('SwissVaultPass#2026', hash)).toBe(true);
    expect(await verifyPassword('wrong-password', hash)).toBe(false);

    const tokenHash1 = hashSessionToken('raw-secret-token');
    const tokenHash2 = hashSessionToken('raw-secret-token');
    expect(tokenHash1).toBe(tokenHash2);
    expect(tokenHash1).toHaveLength(64);
  });

  it('rejects cross-origin mutating requests via CSRF Origin check and allows same-origin', () => {
    const badReq = new NextRequest('http://localhost:3000/api/v1/auth/login', {
      method: 'POST',
      headers: {
        host: 'localhost:3000',
        origin: 'https://evil-attacker.example',
      },
    });
    expect(() => assertSameOrigin(badReq)).toThrowError(/Cross-origin/);

    const goodReq = new NextRequest('http://localhost:3000/api/v1/auth/login', {
      method: 'POST',
      headers: {
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
      },
    });
    expect(() => assertSameOrigin(goodReq)).not.toThrow();
  });

  it('enforces sliding-window rate limits cleanly', () => {
    enforceRateLimit('test-ip', 2, 60_000);
    enforceRateLimit('test-ip', 2, 60_000);
    expect(() => enforceRateLimit('test-ip', 2, 60_000)).toThrowError(/Too many requests/);
  });

  it('parses and formats USD integer cents without floating-point errors', () => {
    expect(parseUsdToCents('$490,000')).toBe(49_000_000n);
    expect(parseUsdToCents('12840.50')).toBe(1_284_050n);
    expect(parseUsdToCents(-50)).toBeNull();
    expect(parseUsdToCents('0')).toBeNull();
    expect(parseUsdToCents('abc')).toBeNull();

    expect(formatUsdFromCents(49_000_000n)).toBe('$490,000');
    expect(formatUsdFromCents(1_284_050n)).toBe('$12,840.50');
    expect(parseDiamondShape('Round Brilliant')).toBe('ROUND_BRILLIANT');
    expect(parseDiamondShape('Emerald Step Cut')).toBe('EMERALD');
  });
});
