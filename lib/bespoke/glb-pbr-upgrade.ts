/**
 * Pure TypeScript Universal Jewelry PBR Upgrader (Vercel Serverless & Local Node.js compatible).
 *
 * Ports `glb_jewelry_pbr_upgrade.py` to `@gltf-transform/core` + `sharp`:
 * 1. Reads any textured Meshy-6 GLB's UV baseColorTexture.
 * 2. Classifies every triangle by UV centroid HSV + local 3x3 facet contrast into:
 *    - Precious Metal (`precious_metal_*`): mirror-polished metallic=0.96, roughness=0.10, original UV texture preserved
 *    - White Diamonds (`white_diamonds_*`): RealDiamond_White_* (metallic=0.0, roughness=0.01, IOR 2.417 extras)
 *    - Colored Gemstones (`colored_gemstones_*`): RealGemstone_Colored_* (vivid median gem color, IOR 2.417 extras)
 * 3. Outputs a multi-material GLB ready for Three.js physical diamond refraction & mirror gold.
 */

import { Document, NodeIO, Primitive } from '@gltf-transform/core';
import sharp from 'sharp';

export type JewelryUpgradeStats = {
  metalKind: 'yellow_gold' | 'rose_gold' | 'white_gold';
  metalFaces: number;
  whiteDiamondFaces: number;
  coloredGemFaces: number;
  totalFaces: number;
};

/**
 * Convert RGB (0..255) to OpenCV-compatible HSV: H in 0..179, S in 0..255, V in 0..255.
 */
function rgbToHsvCv(r: number, g: number, b: number): [number, number, number] {
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  const max = Math.max(rf, gf, bf);
  const min = Math.min(rf, gf, bf);
  const d = max - min;

  let hDeg = 0;
  if (d > 1e-6) {
    if (max === rf) {
      hDeg = 60 * (((gf - bf) / d) % 6);
    } else if (max === gf) {
      hDeg = 60 * ((bf - rf) / d + 2);
    } else {
      hDeg = 60 * ((rf - gf) / d + 4);
    }
    if (hDeg < 0) hDeg += 360;
  }

  const s = max > 1e-6 ? d / max : 0;
  return [hDeg * 0.5, s * 255, max * 255];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  const max = Math.max(rf, gf, bf);
  const min = Math.min(rf, gf, bf);
  const l = (max + min) * 0.5;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rf) h = (gf - bf) / d + (gf < bf ? 6 : 0);
  else if (max === gf) h = (bf - rf) / d + 2;
  else h = (rf - gf) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) return [l, l, l];
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue2rgb(p, q, h + 1 / 3), hue2rgb(p, q, h), hue2rgb(p, q, h - 1 / 3)];
}

function detectMetalKind(
  samples: Array<[number, number, number]>,
  alloyHint = '',
): 'yellow_gold' | 'rose_gold' | 'white_gold' {
  const hint = alloyHint.toLowerCase();
  if (hint.includes('yellow')) return 'yellow_gold';
  if (hint.includes('rose') || hint.includes('pink gold')) return 'rose_gold';
  if (hint.includes('white') || hint.includes('platinum') || hint.includes('silver')) return 'white_gold';

  let warm = 0;
  let rose = 0;
  for (const [r, g, b] of samples) {
    const [h, s, v] = rgbToHsvCv(r, g, b);
    if (h >= 10 && h <= 34 && s >= 42 && v >= 70) warm++;
    if ((h <= 12 || h >= 168) && s >= 35 && s <= 145 && v >= 95) rose++;
  }
  if (warm > samples.length * 0.14) return 'yellow_gold';
  if (rose > samples.length * 0.14) return 'rose_gold';
  return 'white_gold';
}

function buildSubPrimitive(
  doc: Document,
  srcPrim: Primitive,
  faceIndices: number[],
  material: ReturnType<Document['createMaterial']>,
): Primitive {
  const buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
  const posAcc = srcPrim.getAttribute('POSITION');
  const normAcc = srcPrim.getAttribute('NORMAL');
  const uvAcc = srcPrim.getAttribute('TEXCOORD_0');
  const idxAcc = srcPrim.getIndices();

  const outIndices = new Uint32Array(faceIndices.length * 3);
  for (let i = 0; i < faceIndices.length; i++) {
    const f = faceIndices[i]!;
    if (idxAcc) {
      outIndices[i * 3] = idxAcc.getScalar(f * 3);
      outIndices[i * 3 + 1] = idxAcc.getScalar(f * 3 + 1);
      outIndices[i * 3 + 2] = idxAcc.getScalar(f * 3 + 2);
    } else {
      outIndices[i * 3] = f * 3;
      outIndices[i * 3 + 1] = f * 3 + 1;
      outIndices[i * 3 + 2] = f * 3 + 2;
    }
  }

  const newIdx = doc.createAccessor().setType('SCALAR').setArray(outIndices).setBuffer(buffer);
  const prim = doc.createPrimitive().setMode(Primitive.Mode.TRIANGLES).setIndices(newIdx).setMaterial(material);
  if (posAcc) prim.setAttribute('POSITION', posAcc);
  if (normAcc) prim.setAttribute('NORMAL', normAcc);
  if (uvAcc) prim.setAttribute('TEXCOORD_0', uvAcc);
  return prim;
}

export async function upgradeJewelryGlb(
  glbBuffer: Buffer,
  alloyHint = '',
): Promise<{ upgradedGlb: Buffer; stats: JewelryUpgradeStats }> {
  const io = new NodeIO();
  const doc = await io.readBinary(new Uint8Array(glbBuffer));

  const stats: JewelryUpgradeStats = {
    metalKind: 'white_gold',
    metalFaces: 0,
    whiteDiamondFaces: 0,
    coloredGemFaces: 0,
    totalFaces: 0,
  };

  let meshCounter = 0;
  const nodes = doc.getRoot().listNodes();

  for (const node of nodes) {
    const mesh = node.getMesh();
    if (!mesh) continue;

    const origPrims = [...mesh.listPrimitives()];
    for (const prim of origPrims) {
      const posAcc = prim.getAttribute('POSITION');
      const uvAcc = prim.getAttribute('TEXCOORD_0');
      const mat = prim.getMaterial();
      const baseTex = mat?.getBaseColorTexture();
      const texBytes = baseTex?.getImage();

      if (!posAcc || !uvAcc || !baseTex || !texBytes) {
        continue;
      }

      const idxAcc = prim.getIndices();
      const numFaces = idxAcc ? Math.floor(idxAcc.getCount() / 3) : Math.floor(posAcc.getCount() / 3);
      if (numFaces <= 0) continue;

      // Decode baseColorTexture with sharp (downscale to max 1024px for fast serverless execution)
      const { data: rgbBuf, info } = await sharp(Buffer.from(texBytes))
        .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

      const w = info.width;
      const h = info.height;
      const gray = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) {
        gray[i] = 0.299 * rgbBuf[i * 3]! + 0.587 * rgbBuf[i * 3 + 1]! + 0.114 * rgbBuf[i * 3 + 2]!;
      }

      const sampleStep = Math.max(1, Math.floor(numFaces / 4000));
      const rgbSamples: Array<[number, number, number]> = [];
      const faceRgb = new Uint8Array(numFaces * 3);
      const faceContrast = new Float32Array(numFaces);

      const uv0: [number, number] = [0, 0];
      const uv1: [number, number] = [0, 0];
      const uv2: [number, number] = [0, 0];

      for (let f = 0; f < numFaces; f++) {
        const i0 = idxAcc ? idxAcc.getScalar(f * 3) : f * 3;
        const i1 = idxAcc ? idxAcc.getScalar(f * 3 + 1) : f * 3 + 1;
        const i2 = idxAcc ? idxAcc.getScalar(f * 3 + 2) : f * 3 + 2;

        uvAcc.getElement(i0, uv0);
        uvAcc.getElement(i1, uv1);
        uvAcc.getElement(i2, uv2);

        const u = ((uv0[0] + uv1[0] + uv2[0]) / 3) % 1;
        const v = ((uv0[1] + uv1[1] + uv2[1]) / 3) % 1;
        const uNorm = u < 0 ? u + 1 : u;
        const vNorm = v < 0 ? v + 1 : v;

        const px = Math.min(w - 1, Math.max(0, Math.round(uNorm * (w - 1))));
        const py = Math.min(h - 1, Math.max(0, Math.round(vNorm * (h - 1))));
        const off = (py * w + px) * 3;
        const r = rgbBuf[off]!;
        const g = rgbBuf[off + 1]!;
        const b = rgbBuf[off + 2]!;

        faceRgb[f * 3] = r;
        faceRgb[f * 3 + 1] = g;
        faceRgb[f * 3 + 2] = b;

        if (f % sampleStep === 0) {
          rgbSamples.push([r, g, b]);
        }

        // Local 3x3 Laplacian contrast (facet sparkle detector for white gold pieces)
        if (px > 0 && px < w - 1 && py > 0 && py < h - 1) {
          const c = gray[py * w + px]!;
          const lap = Math.abs(
            4 * c -
              gray[py * w + (px - 1)]! -
              gray[py * w + (px + 1)]! -
              gray[(py - 1) * w + px]! -
              gray[(py + 1) * w + px]!,
          );
          faceContrast[f] = lap;
        }
      }

      const metalKind = detectMetalKind(rgbSamples, alloyHint);
      stats.metalKind = metalKind;

      // Compute 68th percentile contrast if white_gold
      let contrastThresh = 6.0;
      if (metalKind === 'white_gold') {
        const sorted = Array.from(faceContrast.filter((_, idx) => idx % sampleStep === 0)).sort((a, b) => a - b);
        if (sorted.length > 0) {
          contrastThresh = Math.max(6.0, sorted[Math.floor(sorted.length * 0.68)] ?? 6.0);
        }
      }

      const metalFaces: number[] = [];
      const whiteFaces: number[] = [];
      const coloredFaces: number[] = [];
      const colR: number[] = [];
      const colG: number[] = [];
      const colB: number[] = [];

      for (let f = 0; f < numFaces; f++) {
        const r = faceRgb[f * 3]!;
        const g = faceRgb[f * 3 + 1]!;
        const b = faceRgb[f * 3 + 2]!;
        const [fh, fs, fv] = rgbToHsvCv(r, g, b);

        const isGoldHue = fh >= 11 && fh <= 33;
        const isColoredGem =
          (!isGoldHue && fs >= 55 && fv >= 65) ||
          (isGoldHue && metalKind === 'white_gold' && fs >= 95 && fv >= 120);

        let isWhiteDiamond = false;
        if (!isColoredGem) {
          if (metalKind === 'yellow_gold' || metalKind === 'rose_gold') {
            isWhiteDiamond = fs <= 48 && fv >= 150;
          } else {
            isWhiteDiamond = fs <= 34 && fv >= 182 && faceContrast[f]! >= contrastThresh;
          }
        }

        if (isColoredGem) {
          coloredFaces.push(f);
          if (coloredFaces.length <= 2000) {
            colR.push(r);
            colG.push(g);
            colB.push(b);
          }
        } else if (isWhiteDiamond) {
          whiteFaces.push(f);
        } else {
          metalFaces.push(f);
        }
      }

      const mIdx = meshCounter++;
      const parentScene = doc.getRoot().listScenes()[0]!;

      // Remove original primitive from mesh and create cleanly named nodes so Three.js applies IOR 2.417 shaders
      mesh.removePrimitive(prim);

      if (metalFaces.length > 0) {
        const metalMat = doc
          .createMaterial(`PreciousMetal_${metalKind}_${mIdx}`)
          .setBaseColorTexture(baseTex)
          .setMetallicFactor(0.96)
          .setRoughnessFactor(0.10);
        const metalMesh = doc
          .createMesh(`precious_metal_${mIdx}`)
          .addPrimitive(buildSubPrimitive(doc, prim, metalFaces, metalMat));
        const metalNode = doc.createNode(`precious_metal_${mIdx}`).setMesh(metalMesh);
        metalNode.setTranslation(node.getTranslation());
        metalNode.setRotation(node.getRotation());
        metalNode.setScale(node.getScale());
        parentScene.addChild(metalNode);
        stats.metalFaces += metalFaces.length;
      }

      if (whiteFaces.length > 0) {
        const diamondMat = doc
          .createMaterial(`RealDiamond_White_${mIdx}`)
          .setBaseColorFactor([248 / 255, 252 / 255, 1.0, 1.0])
          .setMetallicFactor(0.0)
          .setRoughnessFactor(0.01)
          .setExtras({ jewelryType: 'diamond', ior: 2.417, transmission: 0.92, clearcoat: 1.0 });
        const diamondMesh = doc
          .createMesh(`white_diamonds_${mIdx}`)
          .addPrimitive(buildSubPrimitive(doc, prim, whiteFaces, diamondMat));
        const diamondNode = doc.createNode(`white_diamonds_${mIdx}`).setMesh(diamondMesh);
        diamondNode.setTranslation(node.getTranslation());
        diamondNode.setRotation(node.getRotation());
        diamondNode.setScale(node.getScale());
        parentScene.addChild(diamondNode);
        stats.whiteDiamondFaces += whiteFaces.length;
      }

      if (coloredFaces.length > 0) {
        // Keep the original UV baseColorTexture so multi-color jewelry (e.g. emerald + ruby on the same piece)
        // preserves every single gemstone's exact hue instead of averaging them into one flat color!
        const gemMat = doc
          .createMaterial(`RealGemstone_Colored_${mIdx}`)
          .setBaseColorTexture(baseTex)
          .setBaseColorFactor([1.0, 1.0, 1.0, 1.0])
          .setMetallicFactor(0.0)
          .setRoughnessFactor(0.015)
          .setExtras({ jewelryType: 'gemstone', ior: 2.417, transmission: 0.72, clearcoat: 1.0 });
        const gemMesh = doc
          .createMesh(`colored_gemstones_${mIdx}`)
          .addPrimitive(buildSubPrimitive(doc, prim, coloredFaces, gemMat));
        const gemNode = doc.createNode(`colored_gemstones_${mIdx}`).setMesh(gemMesh);
        gemNode.setTranslation(node.getTranslation());
        gemNode.setRotation(node.getRotation());
        gemNode.setScale(node.getScale());
        parentScene.addChild(gemNode);
        stats.coloredGemFaces += coloredFaces.length;
      }

      stats.totalFaces += numFaces;
    }
  }

  const outBytes = await io.writeBinary(doc);
  return { upgradedGlb: Buffer.from(outBytes), stats };
}
