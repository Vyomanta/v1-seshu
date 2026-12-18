/**
 * Professional Jewelry Manufacturing BOM Engine:
 * - Official GIA / Belgian Diamond Sieve Size Chart (000-0000 to 10-10.5)
 * - 3D Mesh Connected-Component Stone Extractor (isolates every diamond/gemstone in mm)
 * - Smart Pavé Ribbon Subdivision (counts individual melee stones when AI meshes fuse a pavé row)
 * - Feature Stone GIA Carat Weight Calculator + 14K / 18K / 22K / PT950 Metal Weight & Ratio Table
 */

export interface SieveBracket {
  sieveSize: string;
  diaMm: number;
  wtPerPc: number;
}

export const DIAMOND_SIEVE_TABLE: readonly SieveBracket[] = [
  { sieveSize: '000-0000', diaMm: 0.80, wtPerPc: 0.004 },
  { sieveSize: '00-000', diaMm: 0.90, wtPerPc: 0.005 },
  { sieveSize: '0-00', diaMm: 1.00, wtPerPc: 0.005 },
  { sieveSize: '0-1', diaMm: 1.10, wtPerPc: 0.006 },
  { sieveSize: '1.5-2', diaMm: 1.20, wtPerPc: 0.008 },
  { sieveSize: '2.5-3', diaMm: 1.30, wtPerPc: 0.010 },
  { sieveSize: '3-3.5', diaMm: 1.40, wtPerPc: 0.012 },
  { sieveSize: '4-4.5', diaMm: 1.50, wtPerPc: 0.015 },
  { sieveSize: '5-5.5', diaMm: 1.60, wtPerPc: 0.018 },
  { sieveSize: '5.5-6', diaMm: 1.70, wtPerPc: 0.020 },
  { sieveSize: '6.5-7', diaMm: 1.85, wtPerPc: 0.025 },
  { sieveSize: '7-7.5', diaMm: 2.00, wtPerPc: 0.032 },
  { sieveSize: '8-8.5', diaMm: 2.20, wtPerPc: 0.042 },
  { sieveSize: '9.5-10', diaMm: 2.40, wtPerPc: 0.055 },
  { sieveSize: '10-10.5', diaMm: 2.50, wtPerPc: 0.060 },
] as const;

export interface FeatureStoneRow {
  shape: string;
  stoneType: string;
  sizeMmLabel: string;
  lengthMm: number;
  widthMm: number;
  pcs: number;
  weightPerPcCt: number;
  totalWeightCt: number;
}

export interface MeleeSieveRow {
  sieveSize: string;
  wtPerPc: number;
  diaMm: number;
  pcs: number;
  totalWt: number;
}

export interface MetalWeightRatioRow {
  karat: string;
  label: string;
  weightGrams: number;
  ratio: number;
}

export interface JewelryGemMetalBom {
  source: 'vision-3d-hybrid' | '3d-measured' | 'pre-3d-estimate';
  overallDimensionsMm: {
    widthMm: number;
    heightMm: number;
    depthMm: number;
    maxSpanMm: number;
  };
  featureStones: FeatureStoneRow[];
  meleeSieveRows: MeleeSieveRow[];
  meleeTotalPcs: number;
  meleeTotalWtCt: number;
  grandTotalPcs: number;
  grandTotalWtCt: number;
  metalVolumeCm3: number;
  metalRows: MetalWeightRatioRow[];
}

export interface VisionDetectedStoneGroup {
  role: 'center' | 'accent' | 'melee';
  shape: string;
  stoneType: string;
  count: number;
  /** Approximate stone diameter/length as a fraction (0.02 – 0.60) of the jewelry piece's max span */
  relativeSizeFraction: number;
  /** Optional aspect ratio (length / width >= 1.0) */
  aspectRatio?: number;
}

export interface GemMeshInput {
  layer: 'white_diamond' | 'colored_gem';
  positions: Float32Array;
  indices: Uint32Array | Uint16Array | null;
}

export interface GemBomHints {
  mainShape: string;
  mainSize: string;
  mainColor: string;
  sideShape: string;
  sideSize: string;
  sideColor: string;
  metal: string;
}

const SHAPE_CARAT_FACTOR: Record<string, { depthRatio: number; factor: number }> = {
  Round: { depthRatio: 0.615, factor: 0.0061 },
  Heart: { depthRatio: 0.61, factor: 0.0059 },
  'Princess (Square)': { depthRatio: 0.70, factor: 0.0083 },
  Oval: { depthRatio: 0.62, factor: 0.0062 },
  Pear: { depthRatio: 0.62, factor: 0.0059 },
  Emerald: { depthRatio: 0.65, factor: 0.0092 },
  Marquise: { depthRatio: 0.61, factor: 0.0058 },
  Cushion: { depthRatio: 0.66, factor: 0.00815 },
  Trillion: { depthRatio: 0.50, factor: 0.0057 },
};

const STONE_SIZE_HINT_MM: Record<string, number> = {
  'Keep Original': 6.5,
  '0.5 ct (~5.1 mm)': 5.1,
  '1.0 ct (~6.5 mm)': 6.5,
  '1.5 ct (~7.4 mm)': 7.4,
  '2.0 ct (~8.1 mm)': 8.1,
  '3.0 ct (~9.3 mm)': 9.3,
};

const SIDE_SIZE_HINT_MM: Record<string, number> = {
  'Keep Original': 1.2,
  'Delicate (~0.9 mm)': 0.9,
  'Classic (~1.2 mm)': 1.2,
  'Bold (~1.6 mm)': 1.6,
  'Statement (~2.0 mm)': 2.0,
};

const METAL_RATIOS: ReadonlyArray<{ karat: string; label: string; ratio: number }> = [
  { karat: '14 KT', label: 'Gold Wt', ratio: 13.83 },
  { karat: '18 KT', label: 'Gold Wt', ratio: 15.58 },
  { karat: '22 KT', label: 'Gold Wt', ratio: 17.80 },
  { karat: 'PT 950', label: 'Metal Wt', ratio: 20.10 },
];

export function matchNearestSieve(diaMm: number): SieveBracket {
  let best = DIAMOND_SIEVE_TABLE[0]!;
  let bestDiff = Math.abs(diaMm - best.diaMm);
  for (let i = 1; i < DIAMOND_SIEVE_TABLE.length; i++) {
    const candidate = DIAMOND_SIEVE_TABLE[i]!;
    const diff = Math.abs(diaMm - candidate.diaMm);
    if (diff < bestDiff) {
      best = candidate;
      bestDiff = diff;
    }
  }
  return best;
}

export function buildMetalWeightRows(metalVolumeCm3: number): MetalWeightRatioRow[] {
  const safeVol = Math.max(0.05, Math.min(5.0, metalVolumeCm3)) * 1.05; // +5% casting allowance
  return METAL_RATIOS.map(m => ({
    karat: m.karat,
    label: m.label,
    weightGrams: Math.round(safeVol * m.ratio * 100) / 100,
    ratio: m.ratio,
  }));
}

function estimateFeatureStoneCarats(lengthMm: number, widthMm: number, shapeHint: string): number {
  const spec = SHAPE_CARAT_FACTOR[shapeHint] ?? SHAPE_CARAT_FACTOR.Round!;
  const depthMm = widthMm * spec.depthRatio;
  const ct = lengthMm * widthMm * depthMm * spec.factor;
  return Math.max(0.05, Math.round(ct * 100) / 100);
}

function roundToQuarterMm(mm: number): number {
  return Math.round(mm * 4) / 4;
}

interface StoneIslandBox {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  triCount: number;
  /** Sampled triangle centroids along X, Y, Z in mm for 1D crown-peak splitting */
  centroidsX: number[];
  centroidsY: number[];
  centroidsZ: number[];
}

/**
 * Counts distinct diamond crown peaks along the longest axis of a fused stone island
 * by binning triangle centroids into ~0.55 mm buckets and detecting local density maxima.
 */
function countCrownPeaksAlongAxis(coords: number[], minVal: number, maxVal: number): number {
  const span = maxVal - minVal;
  if (span < 2.8 || coords.length < 16) return 1;
  const binSize = 0.55;
  const numBins = Math.max(5, Math.min(80, Math.ceil(span / binSize)));
  const hist = new Float64Array(numBins);
  for (let i = 0; i < coords.length; i++) {
    const b = Math.min(numBins - 1, Math.max(0, Math.floor(((coords[i]! - minVal) / span) * numBins)));
    hist[b] = hist[b]! + 1;
  }
  // Smooth histogram with [0.25, 0.5, 0.25] kernel
  const smooth = new Float64Array(numBins);
  for (let i = 0; i < numBins; i++) {
    const left = i > 0 ? hist[i - 1]! : hist[i]!;
    const right = i < numBins - 1 ? hist[i + 1]! : hist[i]!;
    smooth[i] = 0.25 * left + 0.5 * hist[i]! + 0.25 * right;
  }
  let maxH = 0;
  for (let i = 0; i < numBins; i++) {
    if (smooth[i]! > maxH) maxH = smooth[i]!;
  }
  if (maxH <= 0) return 1;

  const minPeakSepBins = Math.max(2, Math.round(1.2 / (span / numBins)));
  const threshold = maxH * 0.28;
  let peaks = 0;
  let lastPeakBin = -minPeakSepBins;
  for (let i = 1; i < numBins - 1; i++) {
    if (
      smooth[i]! >= threshold &&
      smooth[i]! >= smooth[i - 1]! &&
      smooth[i]! > smooth[i + 1]! &&
      i - lastPeakBin >= minPeakSepBins
    ) {
      peaks++;
      lastPeakBin = i;
    }
  }
  return Math.max(1, peaks);
}

/**
 * Fast Union-Find connected-component extractor on a single gem mesh bucket.
 * Merges vertices within 0.22 mm so split-normal / UV-seam vertices of the same stone form one island.
 */
function extractStoneIslandsMm(
  mesh: GemMeshInput,
  mmPerUnit: number,
): StoneIslandBox[] {
  const pos = mesh.positions;
  const idx = mesh.indices;
  const triCount = idx ? Math.floor(idx.length / 3) : Math.floor(pos.length / 9);
  if (triCount === 0) return [];

  // Quantize vertices to 0.22 mm spatial keys so split-normal / UV-seam vertices of the same stone merge cleanly
  const cellScale = mmPerUnit / 0.22;
  const keyToCellId = new Map<string, number>();
  const triCells = new Int32Array(triCount * 3);
  let nextCellId = 0;

  for (let t = 0; t < triCount; t++) {
    for (let k = 0; k < 3; k++) {
      const vi = (idx ? idx[t * 3 + k]! : t * 3 + k) * 3;
      const qx = Math.round(pos[vi]! * cellScale);
      const qy = Math.round(pos[vi + 1]! * cellScale);
      const qz = Math.round(pos[vi + 2]! * cellScale);
      const key = `${qx},${qy},${qz}`;
      let cid = keyToCellId.get(key);
      if (cid === undefined) {
        cid = nextCellId++;
        keyToCellId.set(key, cid);
      }
      triCells[t * 3 + k] = cid;
    }
  }

  const parent = new Int32Array(nextCellId);
  for (let i = 0; i < nextCellId; i++) parent[i] = i;

  const find = (x: number): number => {
    let r = x;
    while (parent[r] !== r) r = parent[r]!;
    let curr = x;
    while (parent[curr] !== r) {
      const nxt = parent[curr]!;
      parent[curr] = r;
      curr = nxt;
    }
    return r;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  for (let t = 0; t < triCount; t++) {
    const c0 = triCells[t * 3]!;
    const c1 = triCells[t * 3 + 1]!;
    const c2 = triCells[t * 3 + 2]!;
    union(c0, c1);
    union(c1, c2);
  }

  const boxes = new Map<number, StoneIslandBox>();

  for (let t = 0; t < triCount; t++) {
    const root = find(triCells[t * 3]!);
    let box = boxes.get(root);
    if (!box) {
      box = {
        minX: Infinity,
        minY: Infinity,
        minZ: Infinity,
        maxX: -Infinity,
        maxY: -Infinity,
        maxZ: -Infinity,
        triCount: 0,
        centroidsX: [],
        centroidsY: [],
        centroidsZ: [],
      };
      boxes.set(root, box);
    }
    box.triCount++;
    let sx = 0, sy = 0, sz = 0;
    for (let k = 0; k < 3; k++) {
      const vi = (idx ? idx[t * 3 + k]! : t * 3 + k) * 3;
      const x = pos[vi]! * mmPerUnit;
      const y = pos[vi + 1]! * mmPerUnit;
      const z = pos[vi + 2]! * mmPerUnit;
      sx += x; sy += y; sz += z;
      if (x < box.minX) box.minX = x;
      if (y < box.minY) box.minY = y;
      if (z < box.minZ) box.minZ = z;
      if (x > box.maxX) box.maxX = x;
      if (y > box.maxY) box.maxY = y;
      if (z > box.maxZ) box.maxZ = z;
    }
    if (box.centroidsX.length < 4000) {
      box.centroidsX.push(sx / 3);
      box.centroidsY.push(sy / 3);
      box.centroidsZ.push(sz / 3);
    }
  }

  return Array.from(boxes.values()).filter(b => b.triCount >= 12);
}

/**
 * Analyzes separated 3D diamond/gemstone meshes and builds the full MatrixGold-style BOM.
 */
export function analyzeGemMeshesToBom(params: {
  gemMeshes: GemMeshInput[];
  mmPerUnit: number;
  overallDimensionsMm: { widthMm: number; heightMm: number; depthMm: number };
  metalVolumeCm3: number;
  hints: GemBomHints;
}): JewelryGemMetalBom {
  const { gemMeshes, mmPerUnit, overallDimensionsMm, metalVolumeCm3, hints } = params;
  const maxSpanMm = Math.round(
    Math.max(overallDimensionsMm.widthMm, overallDimensionsMm.heightMm, overallDimensionsMm.depthMm) * 10
  ) / 10;

  const featureMap = new Map<string, FeatureStoneRow>();
  const meleeMap = new Map<string, MeleeSieveRow>();

  const defaultMainShape =
    hints.mainShape && hints.mainShape !== 'Keep Original' ? hints.mainShape : 'Round';
  const defaultColoredLabel =
    hints.mainColor && hints.mainColor !== 'Keep Original' ? hints.mainColor : 'Colored Gemstone';

  const addMeleeStone = (diaMm: number, count: number) => {
    const bracket = matchNearestSieve(Math.max(0.75, Math.min(2.55, diaMm)));
    const existing = meleeMap.get(bracket.sieveSize);
    if (existing) {
      existing.pcs += count;
      existing.totalWt = Math.round(existing.pcs * existing.wtPerPc * 100) / 100;
    } else {
      meleeMap.set(bracket.sieveSize, {
        sieveSize: bracket.sieveSize,
        wtPerPc: bracket.wtPerPc,
        diaMm: bracket.diaMm,
        pcs: count,
        totalWt: Math.round(count * bracket.wtPerPc * 100) / 100,
      });
    }
  };

  const addFeatureStone = (lenMm: number, widMm: number, shape: string, stoneType: string, count: number) => {
    const rLen = roundToQuarterMm(Math.min(13, lenMm));
    const rWid = roundToQuarterMm(Math.min(13, widMm));
    const wtPc = estimateFeatureStoneCarats(rLen, rWid, shape);
    const sizeLabel = `${rLen.toFixed(2)} × ${rWid.toFixed(2)}`;
    const key = `${shape}|${stoneType}|${sizeLabel}`;
    const existing = featureMap.get(key);
    if (existing) {
      existing.pcs += count;
      existing.totalWeightCt = Math.round(existing.pcs * existing.weightPerPcCt * 100) / 100;
    } else {
      featureMap.set(key, {
        shape,
        stoneType,
        sizeMmLabel: sizeLabel,
        lengthMm: rLen,
        widthMm: rWid,
        pcs: count,
        weightPerPcCt: wtPc,
        totalWeightCt: Math.round(count * wtPc * 100) / 100,
      });
    }
  };

  for (const mesh of gemMeshes) {
    const islands = extractStoneIslandsMm(mesh, mmPerUnit);
    for (const box of islands) {
      const spanX = box.maxX - box.minX;
      const spanY = box.maxY - box.minY;
      const spanZ = box.maxZ - box.minZ;
      const dims = [spanX, spanY, spanZ].sort((a, b) => b - a);
      const dMax = dims[0]!;
      const dMid = dims[1]!;
      const dMin = dims[2]!;

      // Skip tiny noise specks (< 0.65 mm)
      if (dMax < 0.65 || dMid < 0.50) continue;

      const stoneType = mesh.layer === 'colored_gem' ? defaultColoredLabel : 'Diamond';

      // Crown-peak count along the island's longest axis (detects touching pairs / rows)
      const longestCoords =
        spanX >= spanY && spanX >= spanZ
          ? { coords: box.centroidsX, min: box.minX, max: box.maxX }
          : spanY >= spanZ
            ? { coords: box.centroidsY, min: box.minY, max: box.maxY }
            : { coords: box.centroidsZ, min: box.minZ, max: box.maxZ };
      const crownPeaks = countCrownPeaksAlongAxis(longestCoords.coords, longestCoords.min, longestCoords.max);

      // 1) Smart touching-pair / pavé row / eternity arc split
      const isFusedCurvedArc = dMax > Math.max(10.5, maxSpanMm * 0.52) && dMin <= 4.5;
      const isElongatedTouchingRow = dMax > dMid * 1.52 && dMid <= 3.4;
      if (isFusedCurvedArc || isElongatedTouchingRow) {
        const arcLengthMm = isFusedCurvedArc ? dMax * 1.22 : dMax;
        const estStoneDia = isFusedCurvedArc
          ? Math.max(0.9, Math.min(2.5, dMin * 0.72))
          : Math.max(0.85, Math.min(2.9, dMid * 0.88));
        const geomCount = Math.max(2, Math.min(48, Math.round(arcLengthMm / (estStoneDia * 1.08))));
        const estCount = crownPeaks >= 2 ? Math.max(crownPeaks, geomCount) : geomCount;
        const perStoneDia = Math.min(estStoneDia, arcLengthMm / estCount);
        if (perStoneDia < 2.60) {
          addMeleeStone(perStoneDia, estCount);
        } else {
          addFeatureStone(perStoneDia, perStoneDia, defaultMainShape, stoneType, estCount);
        }
        continue;
      }

      // 2) Wide touching cluster with >= 2 distinct crown peaks (e.g., 2 adjacent 2.1 mm stones fused into 4.25 x 4.00)
      if (crownPeaks >= 2 && dMax <= 8.5 && dMid <= 4.6 && mesh.layer === 'white_diamond') {
        const perStoneDia = Math.max(0.9, dMax / crownPeaks);
        if (perStoneDia < 2.60) {
          addMeleeStone(perStoneDia, crownPeaks);
        } else {
          addFeatureStone(perStoneDia, Math.min(dMid, perStoneDia), defaultMainShape, stoneType, crownPeaks);
        }
        continue;
      }

      // 3) Single melee diamond (0.65 mm – 2.59 mm)
      if (dMax < 2.60) {
        addMeleeStone((dMax + dMid) * 0.5, 1);
        continue;
      }

      // 4) Single Feature / Center Stone (2.60 mm – 13.0 mm)
      addFeatureStone(dMax, dMid, defaultMainShape, stoneType, 1);
    }
  }

  // Fallback if mesh had no separable gem clusters (e.g. raw unsplit GLB)
  if (featureMap.size === 0 && meleeMap.size === 0) {
    return buildPre3DEstimatedBom(hints, metalVolumeCm3, overallDimensionsMm);
  }

  const featureStones = Array.from(featureMap.values()).sort((a, b) => b.lengthMm - a.lengthMm);
  const meleeSieveRows = Array.from(meleeMap.values()).sort((a, b) => a.diaMm - b.diaMm);

  const meleeTotalPcs = meleeSieveRows.reduce((s, r) => s + r.pcs, 0);
  const meleeTotalWtCt = Math.round(meleeSieveRows.reduce((s, r) => s + r.totalWt, 0) * 100) / 100;
  const featureTotalPcs = featureStones.reduce((s, r) => s + r.pcs, 0);
  const featureTotalWtCt = Math.round(featureStones.reduce((s, r) => s + r.totalWeightCt, 0) * 100) / 100;

  return {
    source: '3d-measured',
    overallDimensionsMm: {
      widthMm: overallDimensionsMm.widthMm,
      heightMm: overallDimensionsMm.heightMm,
      depthMm: overallDimensionsMm.depthMm,
      maxSpanMm,
    },
    featureStones,
    meleeSieveRows,
    meleeTotalPcs,
    meleeTotalWtCt,
    grandTotalPcs: featureTotalPcs + meleeTotalPcs,
    grandTotalWtCt: Math.round((featureTotalWtCt + meleeTotalWtCt) * 100) / 100,
    metalVolumeCm3: Math.round(metalVolumeCm3 * 1000) / 1000,
    metalRows: buildMetalWeightRows(metalVolumeCm3),
  };
}

/**
 * Builds a clean pre-3D estimate BOM from user dropdown selections (upgraded to 3D-Measured once GLB loads).
 */
export function buildPre3DEstimatedBom(
  hints: GemBomHints,
  metalVolumeCm3 = 0.34,
  dimsMm = { widthMm: 22.0, heightMm: 22.0, depthMm: 7.5 },
): JewelryGemMetalBom {
  const shape = hints.mainShape && hints.mainShape !== 'Keep Original' ? hints.mainShape : 'Round';
  const stoneType =
    hints.mainColor && hints.mainColor !== 'Keep Original' ? hints.mainColor : 'Diamond';
  const widMm = STONE_SIZE_HINT_MM[hints.mainSize] ?? 6.5;
  const aspect =
    shape === 'Oval' ? 1.38 : shape === 'Pear' ? 1.48 : shape === 'Emerald' ? 1.36 : shape === 'Marquise' ? 1.85 : shape === 'Cushion' ? 1.06 : 1.0;
  const lenMm = roundToQuarterMm(widMm * aspect);
  const wtPc = estimateFeatureStoneCarats(lenMm, widMm, shape);

  const featureStones: FeatureStoneRow[] = [
    {
      shape,
      stoneType,
      sizeMmLabel: `${lenMm.toFixed(2)} × ${widMm.toFixed(2)}`,
      lengthMm: lenMm,
      widthMm: widMm,
      pcs: 1,
      weightPerPcCt: wtPc,
      totalWeightCt: wtPc,
    },
  ];

  // Include estimated side pavé sieve row if user selected side options (or default 14-stone classic pavé estimate)
  const sideDia = SIDE_SIZE_HINT_MM[hints.sideSize] ?? 1.2;
  const bracket = matchNearestSieve(sideDia);
  const estSidePcs = hints.sideSize === 'Statement (~2.0 mm)' ? 10 : hints.sideSize === 'Delicate (~0.9 mm)' ? 20 : 14;
  const meleeSieveRows: MeleeSieveRow[] = [
    {
      sieveSize: bracket.sieveSize,
      wtPerPc: bracket.wtPerPc,
      diaMm: bracket.diaMm,
      pcs: estSidePcs,
      totalWt: Math.round(estSidePcs * bracket.wtPerPc * 100) / 100,
    },
  ];

  const meleeTotalPcs = estSidePcs;
  const meleeTotalWtCt = meleeSieveRows[0]!.totalWt;

  return {
    source: 'pre-3d-estimate',
    overallDimensionsMm: {
      widthMm: dimsMm.widthMm,
      heightMm: dimsMm.heightMm,
      depthMm: dimsMm.depthMm,
      maxSpanMm: Math.round(Math.max(dimsMm.widthMm, dimsMm.heightMm, dimsMm.depthMm) * 10) / 10,
    },
    featureStones,
    meleeSieveRows,
    meleeTotalPcs,
    meleeTotalWtCt,
    grandTotalPcs: 1 + meleeTotalPcs,
    grandTotalWtCt: Math.round((wtPc + meleeTotalWtCt) * 100) / 100,
    metalVolumeCm3: Math.round(metalVolumeCm3 * 1000) / 1000,
    metalRows: buildMetalWeightRows(metalVolumeCm3),
  };
}

/**
 * Generates an Excel/ERP-ready CSV Bill of Materials matching the MatrixGold job sheet layout.
 */
export function formatGemBomCsv(bom: JewelryGemMetalBom, title: string): string {
  const lines: string[] = [];
  lines.push(`"Lumiere CAD Gem & Metal Specification","${title.replace(/"/g, '""')}"`);
  lines.push(
    `"Measurement Source","${bom.source === '3d-measured' ? '3D Calibrated Mesh (mm)' : 'Pre-3D Estimate'}","Overall Size (mm)","${bom.overallDimensionsMm.widthMm} x ${bom.overallDimensionsMm.heightMm} x ${bom.overallDimensionsMm.depthMm}"`
  );
  lines.push('');

  lines.push('FEATURE / CENTER STONES');
  lines.push('CUT / SHAPE,STONE,SIZE (MM),PCS,WT/PC (CT),TOTAL WT (CTW)');
  for (const f of bom.featureStones) {
    lines.push(
      `"${f.shape}","${f.stoneType}","${f.sizeMmLabel}",${f.pcs},${f.weightPerPcCt.toFixed(3)},${f.totalWeightCt.toFixed(2)}`
    );
  }
  lines.push('');

  lines.push('MELEE / SIDE DIAMOND SIEVE BREAKDOWN');
  lines.push('SIEVE SIZE,DIA WT/PC,DIA MM,DIA PCS,DIA WT');
  for (const m of bom.meleeSieveRows) {
    lines.push(
      `"${m.sieveSize}",${m.wtPerPc.toFixed(3)},${m.diaMm.toFixed(2)},${m.pcs},${m.totalWt.toFixed(2)}`
    );
  }
  lines.push(`"Total",,,${bom.meleeTotalPcs},${bom.meleeTotalWtCt.toFixed(2)}`);
  lines.push(`"Grand Total (All Stones)",,,${bom.grandTotalPcs},${bom.grandTotalWtCt.toFixed(2)}`);
  lines.push('');

  lines.push('METAL CASTING WEIGHTS (+5% ALLOWANCE)');
  lines.push('KARAT / ALLOY,LABEL,WEIGHT (GM),RATIO (G/CM3)');
  for (const mr of bom.metalRows) {
    lines.push(`"${mr.karat}","${mr.label}",${mr.weightGrams.toFixed(2)},${mr.ratio.toFixed(2)}`);
  }

  return lines.join('\r\n');
}

/**
 * Fuses high-precision 2D Vision stone counts & relative sizes with the 3D-calibrated millimeter span & metal volume.
 */
export function mergeVisionWith3DScale(params: {
  groups: VisionDetectedStoneGroup[];
  overallDimensionsMm: { widthMm: number; heightMm: number; depthMm: number; maxSpanMm: number };
  metalVolumeCm3: number;
}): JewelryGemMetalBom {
  const { groups, overallDimensionsMm, metalVolumeCm3 } = params;
  const maxSpanMm = Math.max(8, overallDimensionsMm.maxSpanMm);

  const featureMap = new Map<string, FeatureStoneRow>();
  const meleeMap = new Map<string, MeleeSieveRow>();

  for (const g of groups) {
    const count = Math.max(1, Math.min(200, Math.round(g.count)));
    const frac = Math.max(0.02, Math.min(0.60, g.relativeSizeFraction));
    const estMm = maxSpanMm * frac;

    if (g.role === 'melee' || estMm < 2.60) {
      const bracket = matchNearestSieve(Math.max(0.75, Math.min(2.55, estMm)));
      const existing = meleeMap.get(bracket.sieveSize);
      if (existing) {
        existing.pcs += count;
        existing.totalWt = Math.round(existing.pcs * existing.wtPerPc * 100) / 100;
      } else {
        meleeMap.set(bracket.sieveSize, {
          sieveSize: bracket.sieveSize,
          wtPerPc: bracket.wtPerPc,
          diaMm: bracket.diaMm,
          pcs: count,
          totalWt: Math.round(count * bracket.wtPerPc * 100) / 100,
        });
      }
    } else {
      const aspect = Math.max(1.0, Math.min(2.2, g.aspectRatio ?? 1.0));
      const lenMm = roundToQuarterMm(Math.min(16, estMm));
      const widMm = roundToQuarterMm(Math.min(16, estMm / aspect));
      const shape = g.shape.trim() || 'Round';
      const stoneType = g.stoneType.trim() || 'Diamond';
      const wtPc = estimateFeatureStoneCarats(lenMm, widMm, shape);
      const sizeLabel = `${lenMm.toFixed(2)} × ${widMm.toFixed(2)}`;
      const key = `${shape}|${stoneType}|${sizeLabel}`;
      const existing = featureMap.get(key);
      if (existing) {
        existing.pcs += count;
        existing.totalWeightCt = Math.round(existing.pcs * existing.weightPerPcCt * 100) / 100;
      } else {
        featureMap.set(key, {
          shape,
          stoneType,
          sizeMmLabel: sizeLabel,
          lengthMm: lenMm,
          widthMm: widMm,
          pcs: count,
          weightPerPcCt: wtPc,
          totalWeightCt: Math.round(count * wtPc * 100) / 100,
        });
      }
    }
  }

  const featureStones = Array.from(featureMap.values()).sort((a, b) => b.lengthMm - a.lengthMm);
  const meleeSieveRows = Array.from(meleeMap.values()).sort((a, b) => a.diaMm - b.diaMm);
  const meleeTotalPcs = meleeSieveRows.reduce((s, r) => s + r.pcs, 0);
  const meleeTotalWtCt = Math.round(meleeSieveRows.reduce((s, r) => s + r.totalWt, 0) * 100) / 100;
  const featureTotalPcs = featureStones.reduce((s, r) => s + r.pcs, 0);
  const featureTotalWtCt = Math.round(featureStones.reduce((s, r) => s + r.totalWeightCt, 0) * 100) / 100;

  return {
    source: 'vision-3d-hybrid',
    overallDimensionsMm,
    featureStones,
    meleeSieveRows,
    meleeTotalPcs,
    meleeTotalWtCt,
    grandTotalPcs: featureTotalPcs + meleeTotalPcs,
    grandTotalWtCt: Math.round((featureTotalWtCt + meleeTotalWtCt) * 100) / 100,
    metalVolumeCm3: Math.round(metalVolumeCm3 * 1000) / 1000,
    metalRows: buildMetalWeightRows(metalVolumeCm3),
  };
}
