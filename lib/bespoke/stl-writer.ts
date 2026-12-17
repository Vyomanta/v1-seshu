/**
 * Pure-Node IEEE Binary STL Writer (millimeter-calibrated, centered at 0,0,0).
 * Produces industry-standard binary `.stl` files ready for Wax/Castable Resin 3D printers,
 * Rhino, MatrixGold, ZBrush, and Materialise Magics.
 */

export interface StlMeshBucket {
  positions: Float32Array;
  indices: Uint32Array | Uint16Array | null;
}

export function writeBinaryStl(
  buckets: StlMeshBucket[],
  center: { x: number; y: number; z: number },
  mmPerUnit: number,
  headerLabel = 'Lumiere CAD Millimeter STL',
): Buffer | null {
  let totalTris = 0;
  for (const b of buckets) {
    const triCount = b.indices
      ? Math.floor(b.indices.length / 3)
      : Math.floor(b.positions.length / 9);
    totalTris += triCount;
  }
  if (totalTris === 0) return null;

  const buf = Buffer.alloc(84 + totalTris * 50);
  // 80-byte ASCII header (zero-padded)
  buf.write(headerLabel.slice(0, 79), 0, 'ascii');
  // 4-byte uint32 triangle count
  buf.writeUInt32LE(totalTris, 80);

  let offset = 84;
  for (const b of buckets) {
    const pos = b.positions;
    const idx = b.indices;
    const triCount = idx ? Math.floor(idx.length / 3) : Math.floor(pos.length / 9);

    for (let t = 0; t < triCount; t++) {
      const i0 = (idx ? idx[t * 3]! : t * 3) * 3;
      const i1 = (idx ? idx[t * 3 + 1]! : t * 3 + 1) * 3;
      const i2 = (idx ? idx[t * 3 + 2]! : t * 3 + 2) * 3;

      const x0 = (pos[i0]! - center.x) * mmPerUnit;
      const y0 = (pos[i0 + 1]! - center.y) * mmPerUnit;
      const z0 = (pos[i0 + 2]! - center.z) * mmPerUnit;

      const x1 = (pos[i1]! - center.x) * mmPerUnit;
      const y1 = (pos[i1 + 1]! - center.y) * mmPerUnit;
      const z1 = (pos[i1 + 2]! - center.z) * mmPerUnit;

      const x2 = (pos[i2]! - center.x) * mmPerUnit;
      const y2 = (pos[i2 + 1]! - center.y) * mmPerUnit;
      const z2 = (pos[i2 + 2]! - center.z) * mmPerUnit;

      // Face normal = normalize((v1 - v0) x (v2 - v0))
      const ux = x1 - x0;
      const uy = y1 - y0;
      const uz = z1 - z0;
      const vx = x2 - x0;
      const vy = y2 - y0;
      const vz = z2 - z0;

      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const nLen = Math.hypot(nx, ny, nz);
      if (nLen > 1e-12) {
        nx /= nLen;
        ny /= nLen;
        nz /= nLen;
      } else {
        nx = 0;
        ny = 0;
        nz = 1;
      }

      buf.writeFloatLE(nx, offset);
      buf.writeFloatLE(ny, offset + 4);
      buf.writeFloatLE(nz, offset + 8);

      buf.writeFloatLE(x0, offset + 12);
      buf.writeFloatLE(y0, offset + 16);
      buf.writeFloatLE(z0, offset + 20);

      buf.writeFloatLE(x1, offset + 24);
      buf.writeFloatLE(y1, offset + 28);
      buf.writeFloatLE(z1, offset + 32);

      buf.writeFloatLE(x2, offset + 36);
      buf.writeFloatLE(y2, offset + 40);
      buf.writeFloatLE(z2, offset + 44);

      buf.writeUInt16LE(0, offset + 48);
      offset += 50;
    }
  }

  return buf;
}
