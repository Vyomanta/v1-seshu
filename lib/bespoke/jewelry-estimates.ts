/**
 * GIA-standard diamond carat weight formulas & metallurgical gold density table (14K / 18K / 22K / PT950).
 */

export const RING_SIZE_DIAMETER_MM: Record<string, number> = {
  'US 4 (14.9 mm)': 14.86,
  'US 5 (15.7 mm)': 15.7,
  'US 6 (16.5 mm)': 16.51,
  'US 7 (17.3 mm)': 17.35,
  'US 8 (18.1 mm)': 18.19,
  'US 9 (19.0 mm)': 18.89,
  'US 10 (19.8 mm)': 19.84,
  'US 11 (20.6 mm)': 20.68,
};

export const STONE_SIZE_MM: Record<string, number> = {
  'Keep Original': 6.5,
  '0.5 ct (~5.1 mm)': 5.1,
  '1.0 ct (~6.5 mm)': 6.5,
  '1.5 ct (~7.4 mm)': 7.4,
  '2.0 ct (~8.1 mm)': 8.1,
  '3.0 ct (~9.3 mm)': 9.3,
};

// GIA carat multipliers: Carat = L * W * Depth * factor (depth ≈ 0.62 * width)
const SHAPE_GIA: Record<string, { aspect: number; depthRatio: number; factor: number }> = {
  'Keep Original': { aspect: 1.0, depthRatio: 0.615, factor: 0.0061 },
  Round: { aspect: 1.0, depthRatio: 0.615, factor: 0.0061 },
  Heart: { aspect: 1.0, depthRatio: 0.61, factor: 0.0059 },
  'Princess (Square)': { aspect: 1.0, depthRatio: 0.70, factor: 0.0083 },
  Oval: { aspect: 1.38, depthRatio: 0.62, factor: 0.0062 },
  Pear: { aspect: 1.48, depthRatio: 0.62, factor: 0.0059 },
  Emerald: { aspect: 1.36, depthRatio: 0.65, factor: 0.0092 },
  Marquise: { aspect: 1.85, depthRatio: 0.61, factor: 0.0058 },
  Cushion: { aspect: 1.06, depthRatio: 0.66, factor: 0.00815 },
};

export function estimateMainDiamondCarat(shape: string, sizeLabel: string): {
  carats: number;
  dimensionsMm: string;
} {
  const widthMm = STONE_SIZE_MM[sizeLabel] ?? 6.5;
  const spec = SHAPE_GIA[shape] ?? SHAPE_GIA.Round!;
  const lengthMm = widthMm * spec.aspect;
  const depthMm = widthMm * spec.depthRatio;
  const carats = lengthMm * widthMm * depthMm * spec.factor;
  return {
    carats: Math.round(carats * 100) / 100,
    dimensionsMm:
      spec.aspect === 1.0
        ? `${widthMm.toFixed(1)} × ${widthMm.toFixed(1)} mm`
        : `${lengthMm.toFixed(1)} × ${widthMm.toFixed(1)} mm`,
  };
}

// Specific gravity (g/cm³) with +5% casting/polishing allowance
export const METAL_DENSITY_G_CM3 = {
  gold14kYellow: 13.07,
  gold14kWhite: 14.55,
  gold18kYellow: 15.58,
  gold18kWhite: 15.65,
  gold22kYellow: 17.8,
  platinum950: 20.1,
} as const;

export function estimateMetalWeightsGrams(metalVolumeCm3: number): {
  g14k: number;
  g18k: number;
  g22k: number;
  pt950: number;
} {
  const safeVol = Math.max(0.05, Math.min(4.5, metalVolumeCm3)) * 1.05;
  return {
    g14k: Math.round(safeVol * METAL_DENSITY_G_CM3.gold14kYellow * 100) / 100,
    g18k: Math.round(safeVol * METAL_DENSITY_G_CM3.gold18kYellow * 100) / 100,
    g22k: Math.round(safeVol * METAL_DENSITY_G_CM3.gold22kYellow * 100) / 100,
    pt950: Math.round(safeVol * METAL_DENSITY_G_CM3.platinum950 * 100) / 100,
  };
}
