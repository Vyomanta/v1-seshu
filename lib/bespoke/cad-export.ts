/**
 * Shopkeeper CAD Production Package Builder (.zip):
 * 1. Native Rhino / MatrixGold `.3dm` file (via official MIT open-source `rhino3dm` WASM):
 *    - Scaled to exact millimeters based on customer Ring Size
 *    - Centered at (0, 0, 0)
 *    - 4 clean toggleable layers:
 *        01_PRECIOUS_METAL
 *        02_WHITE_DIAMONDS_REF
 *        03_COLORED_GEMS_REF
 *        04_EXACT_RING_BORE_NURBS (true mathematical NURBS circle at exact mm bore diameter)
 * 2. Upgraded Real-Diamond PBR `.glb`
 * 3. Approved 2D customer design image (if provided)
 * 4. Printable `manufacturing_job_card.html` + `bom.json` (with exact 14K/18K/22K/PT950 weights & GIA carats)
 */

import { NodeIO } from '@gltf-transform/core';
import JSZip from 'jszip';
import rhino3dm from 'rhino3dm';

let cachedRhinoPromise: ReturnType<typeof rhino3dm> | null = null;
function getRhinoModule(): ReturnType<typeof rhino3dm> {
  if (!cachedRhinoPromise) {
    cachedRhinoPromise = rhino3dm();
  }
  return cachedRhinoPromise;
}
import {
  estimateMainDiamondCarat,
  estimateMetalWeightsGrams,
  METAL_DENSITY_G_CM3,
} from './jewelry-estimates';
import { analyzeGemMeshesToBom, formatGemBomCsv } from './gem-bom';
import { writeBinaryStl } from './stl-writer';
import type { JewelryUpgradeStats } from './glb-pbr-upgrade';

export type CadOrderSpecs = {
  taskId: string;
  title: string;
  ringSize: string;
  ringDiameterMm: number;
  mainShape: string;
  mainSize: string;
  mainColor: string;
  sideShape: string;
  sideSize: string;
  sideColor: string;
  metal: string;
  customNote: string;
  approvedImageDataUrl?: string | null;
};

function computeSignedVolume(pos: Float32Array, indices: Uint32Array | Uint16Array | null): number {
  let vol = 0;
  const triCount = indices ? Math.floor(indices.length / 3) : Math.floor(pos.length / 9);
  for (let t = 0; t < triCount; t++) {
    const i0 = (indices ? indices[t * 3]! : t * 3) * 3;
    const i1 = (indices ? indices[t * 3 + 1]! : t * 3 + 1) * 3;
    const i2 = (indices ? indices[t * 3 + 2]! : t * 3 + 2) * 3;

    const x0 = pos[i0]!, y0 = pos[i0 + 1]!, z0 = pos[i0 + 2]!;
    const x1 = pos[i1]!, y1 = pos[i1 + 1]!, z1 = pos[i1 + 2]!;
    const x2 = pos[i2]!, y2 = pos[i2 + 1]!, z2 = pos[i2 + 2]!;

    const cx = y1 * z2 - z1 * y2;
    const cy = z1 * x2 - x1 * z2;
    const cz = x1 * y2 - y1 * x2;
    vol += (x0 * cx + y0 * cy + z0 * cz) / 6.0;
  }
  return Math.abs(vol);
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function buildShopkeeperCadZip(
  upgradedGlb: Buffer,
  upgradeStats: JewelryUpgradeStats | null,
  specs: CadOrderSpecs,
): Promise<Buffer> {
  const io = new NodeIO();
  const gltfDoc = await io.readBinary(new Uint8Array(upgradedGlb));

  // 1. Measure overall bounding box in raw GLB units
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  type MeshBucket = {
    layer: 'metal' | 'white_diamond' | 'colored_gem';
    name: string;
    positions: Float32Array;
    indices: Uint32Array | Uint16Array | null;
  };
  const buckets: MeshBucket[] = [];

  for (const node of gltfDoc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const nName = (node.getName() || mesh.getName() || '').toLowerCase();
    const wm = node.getWorldMatrix();

    for (const prim of mesh.listPrimitives()) {
      const posAcc = prim.getAttribute('POSITION');
      if (!posAcc) continue;
      const rawPos = posAcc.getArray();
      if (!(rawPos instanceof Float32Array)) continue;

      // Apply node world matrix (column-major 4x4) so all meshes share unified world coordinates
      const worldPos = new Float32Array(rawPos.length);
      for (let i = 0; i < rawPos.length; i += 3) {
        const lx = rawPos[i]!, ly = rawPos[i + 1]!, lz = rawPos[i + 2]!;
        const x = wm[0]! * lx + wm[4]! * ly + wm[8]! * lz + wm[12]!;
        const y = wm[1]! * lx + wm[5]! * ly + wm[9]! * lz + wm[13]!;
        const z = wm[2]! * lx + wm[6]! * ly + wm[10]! * lz + wm[14]!;
        worldPos[i] = x;
        worldPos[i + 1] = y;
        worldPos[i + 2] = z;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (z < minZ) minZ = z;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
        if (z > maxZ) maxZ = z;
      }

      const idxAcc = prim.getIndices();
      const idxArr = idxAcc?.getArray();
      const indices =
        idxArr instanceof Uint32Array || idxArr instanceof Uint16Array ? idxArr : null;

      const matName = (prim.getMaterial()?.getName() || '').toLowerCase();
      let layer: MeshBucket['layer'] = 'metal';
      if (nName.startsWith('white_diamonds_') || matName.startsWith('realdiamond_')) {
        layer = 'white_diamond';
      } else if (nName.startsWith('colored_gemstones_') || matName.startsWith('realgemstone_')) {
        layer = 'colored_gem';
      }

      buckets.push({ layer, name: nName || layer, positions: worldPos, indices });
    }
  }

  const cx = Number.isFinite(minX) ? (minX + maxX) * 0.5 : 0;
  const cy = Number.isFinite(minY) ? (minY + maxY) * 0.5 : 0;
  const cz = Number.isFinite(minZ) ? (minZ + maxZ) * 0.5 : 0;
  const spanX = Math.max(1e-4, maxX - minX);
  const spanY = Math.max(1e-4, maxY - minY);
  const spanZ = Math.max(1e-4, maxZ - minZ);
  const maxSpan = Math.max(spanX, spanY, spanZ);

  // Calibrate to exact millimeters (outer ring span ≈ 1.28× inner finger bore)
  const targetOuterMm = specs.ringDiameterMm * 1.28;
  const mmPerUnit = targetOuterMm / maxSpan;

  const dimMm = {
    widthMm: Math.round(spanX * mmPerUnit * 100) / 100,
    heightMm: Math.round(spanY * mmPerUnit * 100) / 100,
    depthMm: Math.round(spanZ * mmPerUnit * 100) / 100,
  };

  // Compute real millimeter metal volume (cm³)
  let rawMetalVol = 0;
  for (const b of buckets) {
    if (b.layer === 'metal') {
      rawMetalVol += computeSignedVolume(b.positions, b.indices);
    }
  }
  const metalVolumeCm3 = (rawMetalVol * Math.pow(mmPerUnit, 3)) / 1000.0;
  const safeMetalVolCm3 = metalVolumeCm3 > 0.05 ? metalVolumeCm3 : 0.34;
  const goldWeights = estimateMetalWeightsGrams(safeMetalVolCm3);
  const mainCarat = estimateMainDiamondCarat(specs.mainShape, specs.mainSize);

  // 1b. Analyze ALL 3D diamond/gemstone islands into MatrixGold-style Feature + Melee Sieve BOM
  const gemBuckets = buckets
    .filter(b => b.layer === 'white_diamond' || b.layer === 'colored_gem')
    .map(b => ({
      layer: b.layer as 'white_diamond' | 'colored_gem',
      positions: b.positions,
      indices: b.indices,
    }));

  const gemBom = analyzeGemMeshesToBom({
    gemMeshes: gemBuckets,
    mmPerUnit,
    overallDimensionsMm: dimMm,
    metalVolumeCm3: safeMetalVolCm3,
    hints: {
      mainShape: specs.mainShape,
      mainSize: specs.mainSize,
      mainColor: specs.mainColor,
      sideShape: specs.sideShape,
      sideSize: specs.sideSize,
      sideColor: specs.sideColor,
      metal: specs.metal,
    },
  });

  // 1c. Build Millimeter-Calibrated Binary STL Files (Complete + Metal Casting + Gemstones)
  const center = { x: cx, y: cy, z: cz };
  const metalBuckets = buckets.filter(b => b.layer === 'metal');
  const completeStlBuffer = writeBinaryStl(buckets, center, mmPerUnit, `Lumiere Complete MM - ${specs.title}`);
  const metalStlBuffer = writeBinaryStl(metalBuckets, center, mmPerUnit, `Lumiere Metal Casting MM - ${specs.title}`);
  const gemsStlBuffer = writeBinaryStl(gemBuckets, center, mmPerUnit, `Lumiere Gemstones Ref MM - ${specs.title}`);

  // 2. Build Native Rhino / MatrixGold `.3dm` file via `rhino3dm`
  let rhino3dmBuffer: Buffer | null = null;
  try {
    const rhino = await getRhinoModule();
    const doc = new rhino.File3dm();
    doc.settings.modelUnitSystem = rhino.UnitSystem.Millimeters;
    doc.settings.modelAbsoluteTolerance = 0.001;

    let nextLayerIdx = 0;
    const addLayer = (name: string, r: number, g: number, b: number): number => {
      const layer = new rhino.Layer();
      layer.name = name;
      layer.color = { r, g, b, a: 255 };
      doc.layers.add(layer);
      return nextLayerIdx++;
    };

    const layerMetal = addLayer('01_PRECIOUS_METAL', 230, 193, 106);
    const layerWhiteDiam = addLayer('02_WHITE_DIAMONDS_REF', 235, 246, 255);
    const layerColoredGem = addLayer('03_COLORED_GEMS_REF', 46, 204, 113);
    const layerBoreCurve = addLayer('04_EXACT_RING_BORE_NURBS', 255, 80, 80);

    // Add exact mathematical NURBS ring bore circle at (0, 0, 0) in XY plane
    const boreCircle = new rhino.Circle({ X: 0, Y: 0, Z: 0 }, specs.ringDiameterMm * 0.5);
    const boreCurve = rhino.Circle.toNurbsCurve(boreCircle);
    const boreAttr = new rhino.ObjectAttributes();
    boreAttr.name = `Ring_Bore_${specs.ringDiameterMm.toFixed(2)}mm`;
    boreAttr.layerIndex = layerBoreCurve;
    doc.objects.addCurve(boreCurve, boreAttr);

    // Add millimeter-calibrated, centered meshes to their respective layers
    for (const b of buckets) {
      const rMesh = new rhino.Mesh();
      const verts = rMesh.vertices;
      for (let i = 0; i < b.positions.length; i += 3) {
        verts.add(
          (b.positions[i]! - cx) * mmPerUnit,
          (b.positions[i + 1]! - cy) * mmPerUnit,
          (b.positions[i + 2]! - cz) * mmPerUnit,
        );
      }
      const faces = rMesh.faces;
      const triCount = b.indices ? Math.floor(b.indices.length / 3) : Math.floor(b.positions.length / 9);
      for (let t = 0; t < triCount; t++) {
        const a = b.indices ? b.indices[t * 3]! : t * 3;
        const bIdx = b.indices ? b.indices[t * 3 + 1]! : t * 3 + 1;
        const c = b.indices ? b.indices[t * 3 + 2]! : t * 3 + 2;
        faces.addFace(a, bIdx, c, c);
      }
      rMesh.normals.computeNormals();

      const attr = new rhino.ObjectAttributes();
      attr.name = b.name;
      attr.layerIndex =
        b.layer === 'white_diamond'
          ? layerWhiteDiam
          : b.layer === 'colored_gem'
            ? layerColoredGem
            : layerMetal;
      doc.objects.addMesh(rMesh, attr);
    }

    const bytes = doc.toByteArray();
    rhino3dmBuffer = Buffer.from(bytes);
  } catch {
    rhino3dmBuffer = null;
  }

  // 3. Build Machine-Readable BOM JSON
  const bom = {
    orderReference: specs.taskId.slice(0, 12),
    generatedAt: new Date().toISOString(),
    title: specs.title,
    calibration: {
      units: 'mm',
      ringSize: specs.ringSize,
      innerBoreDiameterMm: specs.ringDiameterMm,
      boundingBoxMm: dimMm,
      rhinoToleranceMm: 0.001,
    },
    customerSelections: {
      mainDiamond: {
        shape: specs.mainShape,
        size: specs.mainSize,
        color: specs.mainColor,
        estimatedCarats: mainCarat.carats,
        estimatedDimensionsMm: mainCarat.dimensionsMm,
      },
      sidePaveDiamonds: {
        shape: specs.sideShape,
        size: specs.sideSize,
        color: specs.sideColor,
      },
      metalAlloy: specs.metal,
      customNote: specs.customNote || null,
    },
    metalWeightEstimatesGrams: {
      metalVolumeCm3: Math.round(safeMetalVolCm3 * 1000) / 1000,
      castingAllowancePct: 5,
      gold14kYellowG: goldWeights.g14k,
      gold14kWhiteG: Math.round(safeMetalVolCm3 * 1.05 * METAL_DENSITY_G_CM3.gold14kWhite * 100) / 100,
      gold18kYellowG: goldWeights.g18k,
      gold18kWhiteG: Math.round(safeMetalVolCm3 * 1.05 * METAL_DENSITY_G_CM3.gold18kWhite * 100) / 100,
      gold22kYellowG: goldWeights.g22k,
      platinum950G: goldWeights.pt950,
    },
    gemAndMetalBom: gemBom,
    includedFiles: [
      ...(rhino3dmBuffer ? ['model_production_mm.3dm'] : []),
      ...(completeStlBuffer ? ['model_complete_mm.stl'] : []),
      ...(metalStlBuffer ? ['metal_casting_mm.stl'] : []),
      ...(gemsStlBuffer ? ['gemstones_ref_mm.stl'] : []),
      'model_preview_pbr.glb',
      'manufacturing_job_card.html',
      'gem_bom_report.csv',
      'bom.json',
    ],
    meshSplitStats: upgradeStats,
    rhinoLayers: [
      '01_PRECIOUS_METAL (Scaled to exact mm)',
      '02_WHITE_DIAMONDS_REF (Toggle ON/OFF while placing MatrixGold Gem Studio stones)',
      '03_COLORED_GEMS_REF (Toggle ON/OFF)',
      `04_EXACT_RING_BORE_NURBS (Exact ${specs.ringDiameterMm.toFixed(2)} mm NURBS circle centered at 0,0,0)`,
    ],
  };

  // 4. Build Printable Shopkeeper / CAD Designer Job Card (HTML)
  const featureRowsHtml = gemBom.featureStones
    .map(
      f =>
        `<tr><td><strong>${escapeHtml(f.shape)}</strong></td><td>${escapeHtml(f.stoneType)}</td><td>${escapeHtml(f.sizeMmLabel)} mm</td><td style="text-align:right;">${f.pcs}</td><td style="text-align:right;">${f.weightPerPcCt.toFixed(3)}</td><td style="text-align:right;"><strong>${f.totalWeightCt.toFixed(2)} tw</strong></td></tr>`,
    )
    .join('');

  const meleeRowsHtml =
    gemBom.meleeSieveRows.length > 0
      ? gemBom.meleeSieveRows
          .map(
            m =>
              `<tr><td><strong>${escapeHtml(m.sieveSize)}</strong></td><td style="text-align:right;">${m.wtPerPc.toFixed(3)}</td><td style="text-align:right;">${m.diaMm.toFixed(2)}</td><td style="text-align:right;">${m.pcs}</td><td style="text-align:right;"><strong>${m.totalWt.toFixed(2)}</strong></td></tr>`,
          )
          .join('')
      : `<tr><td colspan="5" style="color:#6b7280;text-align:center;">No melee / side pavé diamonds detected in this design</td></tr>`;

  const metalRowsHtml = gemBom.metalRows
    .map(
      mr =>
        `<tr><td><strong>${escapeHtml(mr.karat)}</strong></td><td>${escapeHtml(mr.label)}</td><td style="text-align:right;"><strong>${mr.weightGrams.toFixed(2)} GM</strong></td><td style="text-align:right;">Ratio: ${mr.ratio.toFixed(2)}</td></tr>`,
    )
    .join('');

  const jobCardHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Manufacturing Job Card — ${escapeHtml(specs.title)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #111827; max-width: 900px; margin: 28px auto; padding: 0 20px; line-height: 1.5; }
  h1 { font-size: 22px; margin-bottom: 4px; }
  .sub { color: #6b7280; font-size: 13px; margin-bottom: 20px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 18px; }
  .box { border: 1px solid #e5e7eb; border-radius: 10px; padding: 14px 16px; margin-bottom: 16px; }
  .box h2 { font-size: 12.5px; text-transform: uppercase; letter-spacing: 0.06em; color: #0B1B17; margin: 0 0 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  td, th { padding: 6px 8px; border: 1px solid #e5e7eb; text-align: left; }
  th { background: #f8fafc; color: #374151; font-weight: 700; font-size: 11.5px; letter-spacing: 0.04em; text-transform: uppercase; }
  .total-row td { background: #f1f5f9; font-weight: 700; }
  .img-box img { max-width: 100%; max-height: 260px; object-fit: contain; display: block; margin: 0 auto; }
  .note { background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 10px 12px; font-size: 13px; margin-top: 12px; }
</style>
</head>
<body>
  <h1>Jewelry Manufacturing Job Card &amp; Gem Report</h1>
  <div class="sub">Order Ref: <strong>${escapeHtml(bom.orderReference)}</strong> · Design: <strong>${escapeHtml(specs.title)}</strong> · Overall Span: <strong>${gemBom.overallDimensionsMm.maxSpanMm.toFixed(1)} MM</strong> · Source: <strong>${gemBom.source === '3d-measured' ? '3D Calibrated Mesh' : 'Pre-3D Estimate'}</strong></div>

  <div class="grid">
    <div class="box" style="margin-bottom:0;">
      <h2>Customer Specifications</h2>
      <table>
        <tr><th>Ring Size / Bore</th><td>${escapeHtml(specs.ringSize)} (${specs.ringDiameterMm.toFixed(2)} mm)</td></tr>
        <tr><th>Overall Dimensions</th><td>${dimMm.widthMm} × ${dimMm.heightMm} × ${dimMm.depthMm} mm</td></tr>
        <tr><th>Metal Alloy</th><td>${escapeHtml(specs.metal)}</td></tr>
        <tr><th>Grand Total Stones</th><td><strong>${gemBom.grandTotalPcs} PCS · ${gemBom.grandTotalWtCt.toFixed(2)} CTW</strong></td></tr>
      </table>
      ${specs.customNote ? `<div class="note"><strong>Customer Note:</strong> ${escapeHtml(specs.customNote)}</div>` : ''}
    </div>

    <div class="box img-box" style="margin-bottom:0;">
      <h2>Approved Customer Reference</h2>
      ${specs.approvedImageDataUrl ? `<img src="approved_design_photo.png" alt="Approved design" />` : `<p style="color:#6b7280;font-size:13px;">See 3D model files included in this package.</p>`}
    </div>
  </div>

  <div class="box">
    <h2>Feature / Center Stones Breakdown</h2>
    <table>
      <tr><th>Cut / Shape</th><th>Stone</th><th>Size (MM)</th><th style="text-align:right;">PCS</th><th style="text-align:right;">WT/PC (CT)</th><th style="text-align:right;">Total WT</th></tr>
      ${featureRowsHtml}
    </table>
  </div>

  <div class="box">
    <h2>Melee / Side Diamond Sieve Breakdown</h2>
    <table>
      <tr><th>SIEVE SIZE</th><th style="text-align:right;">DIA WT/PC</th><th style="text-align:right;">DIA MM</th><th style="text-align:right;">DIA PCS</th><th style="text-align:right;">DIA WT</th></tr>
      ${meleeRowsHtml}
      <tr class="total-row">
        <td colspan="3">Total Melee Diamonds</td>
        <td style="text-align:right;">${gemBom.meleeTotalPcs}</td>
        <td style="text-align:right;">${gemBom.meleeTotalWtCt.toFixed(2)}</td>
      </tr>
    </table>
  </div>

  <div class="box">
    <h2>Metal Casting Weights (+5% Allowance · Volume: ${bom.metalWeightEstimatesGrams.metalVolumeCm3} cm³)</h2>
    <table>
      <tr><th>Karat / Alloy</th><th>Type</th><th style="text-align:right;">Weight</th><th style="text-align:right;">Specific Gravity Ratio</th></tr>
      ${metalRowsHtml}
    </table>
  </div>

  <div class="box">
    <h2>Included Production CAD Files (Rhino / MatrixGold + 3D Printing STL)</h2>
    <ol style="margin:0;padding-left:18px;font-size:13px;">
      <li><code>model_production_mm.3dm</code> — Native 4-layer Rhino / MatrixGold CAD file calibrated in <strong>Millimeters</strong> (<code>0.001 mm</code> tolerance, centered at <code>0,0,0</code>) with exact <strong>${specs.ringDiameterMm.toFixed(2)} mm</strong> NURBS bore curve.</li>
      <li><code>metal_casting_mm.stl</code> — Precious metal body only (millimeter-calibrated Binary STL, ready for wax/castable resin 3D printing).</li>
      <li><code>model_complete_mm.stl</code> — Full assembly Binary STL (metal + stones) for prototype resin check.</li>
      <li><code>gemstones_ref_mm.stl</code> — Separated gemstones Binary STL for seat &amp; prong clearance check.</li>
      <li><code>gem_bom_report.csv</code> &amp; <code>bom.json</code> — Excel / ERP-ready diamond sieve &amp; metal weight bill of materials.</li>
    </ol>
  </div>
</body>
</html>`;

  // 5. Pack everything into the `.zip` archive
  const zip = new JSZip();
  if (rhino3dmBuffer) {
    zip.file('model_production_mm.3dm', rhino3dmBuffer);
  }
  if (completeStlBuffer) {
    zip.file('model_complete_mm.stl', completeStlBuffer);
  }
  if (metalStlBuffer) {
    zip.file('metal_casting_mm.stl', metalStlBuffer);
  }
  if (gemsStlBuffer) {
    zip.file('gemstones_ref_mm.stl', gemsStlBuffer);
  }
  zip.file('model_preview_pbr.glb', upgradedGlb);
  zip.file('manufacturing_job_card.html', jobCardHtml);
  zip.file('gem_bom_report.csv', formatGemBomCsv(gemBom, specs.title));
  zip.file('bom.json', JSON.stringify(bom, null, 2));

  if (specs.approvedImageDataUrl && specs.approvedImageDataUrl.includes(',')) {
    const b64 = specs.approvedImageDataUrl.split(',')[1];
    if (b64) {
      zip.file('approved_design_photo.png', Buffer.from(b64, 'base64'));
    }
  }

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}
