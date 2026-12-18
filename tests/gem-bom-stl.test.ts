import { describe, it, expect } from 'vitest';
import {
  analyzeGemMeshesToBom,
  formatGemBomCsv,
  matchNearestSieve,
  mergeVisionWith3DScale,
} from '@/lib/bespoke/gem-bom';
import { writeBinaryStl } from '@/lib/bespoke/stl-writer';

function makeBoxTriangles(
  cx: number,
  cy: number,
  cz: number,
  dx: number,
  dy: number,
  dz: number,
): Float32Array {
  const x0 = cx - dx / 2, x1 = cx + dx / 2;
  const y0 = cy - dy / 2, y1 = cy + dy / 2;
  const z0 = cz - dz / 2, z1 = cz + dz / 2;
  // 12 triangles (36 vertices) of a closed box
  return new Float32Array([
    x0,y0,z1, x1,y0,z1, x1,y1,z1,  x0,y0,z1, x1,y1,z1, x0,y1,z1,
    x1,y0,z0, x0,y0,z0, x0,y1,z0,  x1,y0,z0, x0,y1,z0, x1,y1,z0,
    x0,y1,z1, x1,y1,z1, x1,y1,z0,  x0,y1,z1, x1,y1,z0, x0,y1,z0,
    x0,y0,z0, x1,y0,z0, x1,y0,z1,  x0,y0,z0, x1,y0,z1, x0,y0,z1,
    x1,y0,z1, x1,y0,z0, x1,y1,z0,  x1,y0,z1, x1,y1,z0, x1,y1,z1,
    x0,y0,z0, x0,y0,z1, x0,y1,z1,  x0,y0,z0, x0,y1,z1, x0,y1,z0,
  ]);
}

describe('Gem & Metal BOM Analyzer + Binary STL Exporter', () => {
  it('maps millimeter diamond diameters to exact GIA/Belgian sieve brackets', () => {
    expect(matchNearestSieve(0.80).sieveSize).toBe('000-0000');
    expect(matchNearestSieve(0.90).sieveSize).toBe('00-000');
    expect(matchNearestSieve(1.20).sieveSize).toBe('1.5-2');
    expect(matchNearestSieve(1.30).sieveSize).toBe('2.5-3');
  });

  it('separates feature stones and melee diamonds from 3D meshes and computes carat & gold weights', () => {
    // 1 center colored gemstone (7.0 x 7.0 x 4.2 mm) + 3 individual melee white diamonds (1.2 mm each)
    const centerGem = makeBoxTriangles(0, 0, 0, 7.0, 7.0, 4.2);
    const melee1 = makeBoxTriangles(10, 0, 0, 1.2, 1.2, 0.75);
    const melee2 = makeBoxTriangles(13, 0, 0, 1.2, 1.2, 0.75);
    const melee3 = makeBoxTriangles(16, 0, 0, 1.2, 1.2, 0.75);
    const mergedMelee = new Float32Array(melee1.length + melee2.length + melee3.length);
    mergedMelee.set(melee1, 0);
    mergedMelee.set(melee2, melee1.length);
    mergedMelee.set(melee3, melee1.length + melee2.length);

    const bom = analyzeGemMeshesToBom({
      gemMeshes: [
        { layer: 'colored_gem', positions: centerGem, indices: null },
        { layer: 'white_diamond', positions: mergedMelee, indices: null },
      ],
      mmPerUnit: 1.0,
      overallDimensionsMm: { widthMm: 20, heightMm: 20, depthMm: 8 },
      metalVolumeCm3: 0.18,
      hints: {
        mainShape: 'Trillion',
        mainSize: '1.5 ct (~7.4 mm)',
        mainColor: 'Emerald Green',
        sideShape: 'Round',
        sideSize: 'Classic (~1.2 mm)',
        sideColor: 'White Diamond',
        metal: '18K Yellow Gold',
      },
    });

    expect(bom.source).toBe('3d-measured');
    expect(bom.featureStones).toHaveLength(1);
    expect(bom.featureStones[0]!.pcs).toBe(1);
    expect(bom.featureStones[0]!.sizeMmLabel).toBe('7.00 × 7.00');
    expect(bom.meleeTotalPcs).toBe(3);
    expect(bom.meleeSieveRows[0]!.sieveSize).toBe('1.5-2');
    expect(bom.grandTotalPcs).toBe(4);
    expect(bom.metalRows.find(r => r.karat === '14 KT')?.ratio).toBe(13.83);
    expect(bom.metalRows.find(r => r.karat === '18 KT')?.ratio).toBe(15.58);

    const csv = formatGemBomCsv(bom, 'Emerald Trillion Earring');
    expect(csv).toContain('SIEVE SIZE,DIA WT/PC,DIA MM,DIA PCS,DIA WT');
    expect(csv).toContain('"1.5-2",0.008,1.20,3,0.02');
  });

  it('writes a valid IEEE Binary STL buffer with exact header + triangle byte length', () => {
    const box = makeBoxTriangles(0, 0, 0, 10, 10, 10); // 12 triangles
    const stl = writeBinaryStl([{ positions: box, indices: null }], { x: 0, y: 0, z: 0 }, 1.0, 'Test STL');
    expect(stl).not.toBeNull();
    // 80-byte header + 4-byte count + 12 * 50 bytes = 684 bytes
    expect(stl!.length).toBe(84 + 12 * 50);
    expect(stl!.readUInt32LE(80)).toBe(12);
    expect(stl!.subarray(0, 8).toString('ascii')).toBe('Test STL');
  });

  it('splits a touching pair of 2.3 mm diamonds (5.0 x 2.5 mm fused island) into 2 melee stones', () => {
    const fusedPair = makeBoxTriangles(0, 0, 0, 5.0, 2.5, 1.5);
    const bom = analyzeGemMeshesToBom({
      gemMeshes: [{ layer: 'white_diamond', positions: fusedPair, indices: null }],
      mmPerUnit: 1.0,
      overallDimensionsMm: { widthMm: 22.2, heightMm: 22.2, depthMm: 5.5 },
      metalVolumeCm3: 0.27,
      hints: {
        mainShape: 'Round',
        mainSize: 'Keep Original',
        mainColor: 'Keep Original',
        sideShape: 'Round',
        sideSize: 'Keep Original',
        sideColor: 'Keep Original',
        metal: '18K Yellow Gold',
      },
    });
    expect(bom.meleeTotalPcs).toBe(2);
    expect(bom.featureStones).toHaveLength(0);
    expect(bom.grandTotalWtCt).toBeLessThan(0.15);
  });

  it('fuses 2D Vision stone counts with 3D millimeter calibration into a MatrixGold BOM', () => {
    const bom = mergeVisionWith3DScale({
      groups: [
        { role: 'center', shape: 'Trillion', stoneType: 'Emerald', count: 2, relativeSizeFraction: 0.35 },
        { role: 'accent', shape: 'Trillion', stoneType: 'Diamond', count: 2, relativeSizeFraction: 0.175 },
        { role: 'melee', shape: 'Round', stoneType: 'Diamond', count: 6, relativeSizeFraction: 0.04 },
        { role: 'melee', shape: 'Round', stoneType: 'Diamond', count: 8, relativeSizeFraction: 0.065 },
      ],
      overallDimensionsMm: { widthMm: 14, heightMm: 20, depthMm: 10, maxSpanMm: 20.0 },
      metalVolumeCm3: 0.18,
    });
    expect(bom.source).toBe('vision-3d-hybrid');
    expect(bom.featureStones).toHaveLength(2);
    expect(bom.featureStones[0]!.sizeMmLabel).toBe('7.00 × 7.00');
    expect(bom.featureStones[0]!.pcs).toBe(2);
    expect(bom.meleeTotalPcs).toBe(14);
    expect(bom.grandTotalPcs).toBe(18);
  });
});
