import * as THREE from 'three';
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js';

export function hullPlanes(points: THREE.Vector3[]) {
  const hull = new ConvexHull().setFromPoints(points);
  const planes: { n: THREE.Vector3; d: number }[] = [];
  for (const face of hull.faces) {
    const n = face.normal;
    const d = n.dot(face.edge.head().point);
    let merged = false;
    for (const p of planes) {
      if (p.n.dot(n) > 0.998 && Math.abs(p.d - d) < 0.008) {
        p.d = Math.max(p.d, d);
        merged = true;
        break;
      }
    }
    if (!merged) planes.push({ n: n.clone(), d });
  }
  const count = Math.min(planes.length, 96);
  const data = new Float32Array(96 * 4);
  for (let i = 0; i < count; i++) {
    data[i * 4] = planes[i].n.x;
    data[i * 4 + 1] = planes[i].n.y;
    data[i * 4 + 2] = planes[i].n.z;
    data[i * 4 + 3] = planes[i].d + 0.0025; // Guard margin: guarantees vertices are strictly inside halfspace
  }
  return { data, count, hull };
}

