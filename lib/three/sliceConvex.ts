import * as THREE from 'three';
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js';

export function getHullVerticesAndEdges(points: THREE.Vector3[]) {
  const hull = new ConvexHull().setFromPoints(points);
  const edges: [number, number][] = [];
  const edgeSet = new Set<string>();
  for (const face of hull.faces) {
    let edge = face.edge;
    do {
      const p1 = edge.tail().point;
      const p2 = edge.head().point;
      let i1 = -1, i2 = -1;
      for (let i = 0; i < points.length; i++) {
        if (points[i].distanceToSquared(p1) < 1e-7) i1 = i;
        if (points[i].distanceToSquared(p2) < 1e-7) i2 = i;
      }
      if (i1 !== -1 && i2 !== -1 && i1 !== i2) {
        const key = i1 < i2 ? `${i1}_${i2}` : `${i2}_${i1}`;
        if (!edgeSet.has(key)) {
          edgeSet.add(key);
          edges.push([i1, i2]);
        }
      }
      edge = edge.next;
    } while (edge !== face.edge);
  }
  return { verts: points, edges };
}

export function sliceConvex(verts: THREE.Vector3[], edges: [number, number][], planeN: THREE.Vector3, planeD: number): [THREE.Vector3[], THREE.Vector3[]] | null {
  const eps = 1e-5;
  const d = verts.map(v => planeN.dot(v) - planeD);
  const pos: THREE.Vector3[] = [];
  const neg: THREE.Vector3[] = [];
  for (let i = 0; i < verts.length; i++) {
    if (d[i] >= -eps) pos.push(verts[i]);
    if (d[i] <= eps) neg.push(verts[i]);
  }
  if (pos.length === verts.length || neg.length === verts.length) return null;

  const inter: THREE.Vector3[] = [];
  for (const [i1, i2] of edges) {
    const d1 = d[i1], d2 = d[i2];
    if ((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) {
      const t = d1 / (d1 - d2);
      const ip = new THREE.Vector3().lerpVectors(verts[i1], verts[i2], t);
      let isDup = false;
      for (const p of inter) {
        if (p.distanceToSquared(ip) < 1e-6) {
          isDup = true;
          break;
        }
      }
      if (!isDup) inter.push(ip);
    }
  }

  if (pos.length + inter.length < 4 || neg.length + inter.length < 4) return null;
  return [[...pos, ...inter], [...neg, ...inter]];
}

export function createShardBufferGeometry(points: THREE.Vector3[]) {
  const hull = new ConvexHull().setFromPoints(points);
  const vertices: number[] = [];
  for (const face of hull.faces) {
    let edge = face.edge;
    const facePoints: THREE.Vector3[] = [];
    do {
      facePoints.push(edge.head().point);
      edge = edge.next;
    } while (edge !== face.edge);

    for (let i = 1; i < facePoints.length - 1; i++) {
      vertices.push(facePoints[0].x, facePoints[0].y, facePoints[0].z);
      vertices.push(facePoints[i].x, facePoints[i].y, facePoints[i].z);
      vertices.push(facePoints[i + 1].x, facePoints[i + 1].y, facePoints[i + 1].z);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geom.computeVertexNormals();
  return geom;
}

