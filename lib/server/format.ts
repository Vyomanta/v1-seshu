import { DiamondShape, Prisma } from '@prisma/client';

/**
 * Formats integer USD cents (BigInt) into a clean display string, e.g. "$490,000" or "$12,840.50".
 */
export function formatUsdFromCents(cents: bigint, showCentsWhenZero = false): string {
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  const whole = abs / 100n;
  const frac = abs % 100n;
  const wholeStr = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const sign = negative ? '-' : '';
  if (frac === 0n && !showCentsWhenZero) {
    return `${sign}$${wholeStr}`;
  }
  return `${sign}$${wholeStr}.${frac.toString().padStart(2, '0')}`;
}

/**
 * Safe conversion from USD cents BigInt to whole/decimal dollars number for JSON charts/sorting.
 */
export function centsToDollarsNumber(cents: bigint): number {
  return Number(cents) / 100;
}

/**
 * Parses a positive USD dollar amount (number or numeric string like "385000" or "$385,000.50")
 * into exact integer cents BigInt. Returns null if invalid or <= 0.
 */
export function parseUsdToCents(input: number | string): bigint | null {
  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input <= 0) return null;
    return BigInt(Math.round(input * 100));
  }
  const cleaned = input.replace(/[$,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, frac = ''] = cleaned.split('.');
  const cents = BigInt(whole) * 100n + BigInt(frac.padEnd(2, '0'));
  return cents > 0n ? cents : null;
}

export function decimalToNumber(val: Prisma.Decimal | number | string | null | undefined): number {
  if (val === null || val === undefined) return 0;
  return Number(val);
}

export function formatCarats(val: Prisma.Decimal | number | string): string {
  return `${Number(val).toFixed(2)} ct`;
}

export function formatDateShort(date: Date | null | undefined): string {
  if (!date) return '';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

const SHAPE_LABEL_MAP: Record<DiamondShape, string> = {
  ROUND_BRILLIANT: 'Round Brilliant',
  CUSHION: 'Cushion',
  EMERALD: 'Emerald',
  RADIANT: 'Radiant',
  OVAL: 'Oval',
  PEAR: 'Pear',
  MARQUISE: 'Marquise',
  ASSCHER: 'Asscher',
};

const LABEL_TO_SHAPE_MAP: Record<string, DiamondShape> = {
  'round brilliant': 'ROUND_BRILLIANT',
  round_brilliant: 'ROUND_BRILLIANT',
  cushion: 'CUSHION',
  emerald: 'EMERALD',
  radiant: 'RADIANT',
  oval: 'OVAL',
  pear: 'PEAR',
  marquise: 'MARQUISE',
  asscher: 'ASSCHER',
};

export function shapeToLabel(shape: DiamondShape): string {
  return SHAPE_LABEL_MAP[shape] ?? shape;
}

export function parseDiamondShape(input: string): DiamondShape | null {
  const key = input.trim().toLowerCase();
  if (LABEL_TO_SHAPE_MAP[key]) return LABEL_TO_SHAPE_MAP[key];
  if (key.includes('round')) return 'ROUND_BRILLIANT';
  if (key.includes('cushion')) return 'CUSHION';
  if (key.includes('emerald')) return 'EMERALD';
  if (key.includes('radiant')) return 'RADIANT';
  if (key.includes('oval')) return 'OVAL';
  if (key.includes('pear')) return 'PEAR';
  if (key.includes('marquise')) return 'MARQUISE';
  if (key.includes('asscher')) return 'ASSCHER';
  return null;
}

/**
 * Generates collision-resistant human-readable business reference codes.
 */
export function generateReferenceCode(prefix: string): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `${prefix}-${hex}`;
}

export interface MonthlyChartPoint {
  month: string;
  valueDollars: number;
  formatted: string;
  heightPct: number;
  isCurrent: boolean;
}

/**
 * Aggregates real database timestamped cent amounts into a 6-month bar-chart series.
 */
export function buildSixMonthSeries(
  items: Array<{ date: Date; amountCents: bigint }>,
  referenceDate: Date = new Date()
): MonthlyChartPoint[] {
  const buckets: Array<{ key: string; label: string; totalCents: bigint }> = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - offset, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-US', { month: 'short' });
    buckets.push({ key, label, totalCents: 0n });
  }

  const bucketMap = new Map(buckets.map((b) => [b.key, b]));
  for (const item of items) {
    const key = `${item.date.getFullYear()}-${String(item.date.getMonth() + 1).padStart(2, '0')}`;
    const target = bucketMap.get(key);
    if (target) {
      target.totalCents += item.amountCents;
    }
  }

  let maxCents = 0n;
  for (const b of buckets) {
    if (b.totalCents > maxCents) maxCents = b.totalCents;
  }

  return buckets.map((b, idx) => {
    const valueDollars = centsToDollarsNumber(b.totalCents);
    const heightPct =
      maxCents > 0n
        ? Math.max(b.totalCents > 0n ? 12 : 4, Math.round((Number(b.totalCents) / Number(maxCents)) * 92))
        : 6;
    return {
      month: b.label,
      valueDollars,
      formatted: formatUsdFromCents(b.totalCents),
      heightPct,
      isCurrent: idx === buckets.length - 1,
    };
  });
}
