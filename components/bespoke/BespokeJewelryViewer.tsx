'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Download, Grid3X3, Loader2, Package, RotateCw, Sparkles } from 'lucide-react';
import {
  createJewelryStudioEnvironment,
  createStudioContactShadow,
} from '@/lib/bespoke/jewelry-studio-env';
import {
  analyzeGemMeshesToBom,
  type GemBomHints,
  type GemMeshInput,
  type JewelryGemMetalBom,
} from '@/lib/bespoke/gem-bom';

const ALLOYS: Record<string, string> = {
  'Original PBR': '#e6c16a',
  '18K Yellow Gold': '#e5c15f',
  '18K White Gold': '#e6e9ef',
  '18K Rose Gold': '#dfa290',
  'Platinum 950': '#d7dce3',
};

type BespokeViewerProps = {
  glbUrl: string | null;
  title: string;
  referenceCode?: string | null;
  loadingLabel?: string | null;
  progressPct?: number | null;
  ringDiameterMm?: number;
  bomHints?: GemBomHints;
  onMetalVolumeCm3?: (volCm3: number) => void;
  onGemBomComputed?: (bom: JewelryGemMetalBom) => void;
  showGlbDownload?: boolean;
  onDownloadCadZip?: () => void;
  downloadingCad?: boolean;
  emptyHint?: string;
};

function computeGeometryVolume(geo: THREE.BufferGeometry): number {
  const pos = geo.attributes.position;
  if (!pos) return 0;
  const idx = geo.index;
  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const cross = new THREE.Vector3();
  let vol = 0;
  const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
  for (let t = 0; t < triCount; t++) {
    const a = idx ? idx.getX(t * 3) : t * 3;
    const b = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
    v0.fromBufferAttribute(pos, a);
    v1.fromBufferAttribute(pos, b);
    v2.fromBufferAttribute(pos, c);
    cross.crossVectors(v1, v2);
    vol += v0.dot(cross) / 6.0;
  }
  return Math.abs(vol);
}

export default function BespokeJewelryViewer({
  glbUrl,
  title,
  referenceCode,
  loadingLabel,
  progressPct,
  ringDiameterMm = 17.35,
  bomHints,
  onMetalVolumeCm3,
  onGemBomComputed,
  showGlbDownload = true,
  onDownloadCadZip,
  downloadingCad = false,
  emptyHint = 'Upload a jewelry photo and click Generate — or select a saved bespoke design to inspect it in 3D.',
}: BespokeViewerProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [alloy, setAlloy] = useState<string>('Original PBR');
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [modelLoading, setModelLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const controlsRef = useRef<OrbitControls | null>(null);
  const rootRef = useRef<THREE.Object3D | null>(null);

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    root.traverse(obj => {
      if (obj instanceof THREE.Mesh) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if ('wireframe' in m) {
            (m as THREE.MeshStandardMaterial).wireframe = wireframe;
          }
        }
      }
    });
  }, [wireframe]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el || !glbUrl) return;

    setModelLoading(true);
    setLoadError(null);

    const width = Math.max(el.clientWidth, 280);
    const height = Math.max(el.clientHeight, 300);

    const isMobileViewport = window.innerWidth <= 768;
    const renderer = new THREE.WebGLRenderer({ antialias: !isMobileViewport, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobileViewport ? 1.25 : 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0B1211');
    const studioEnvTarget = createJewelryStudioEnvironment(renderer);
    scene.environment = studioEnvTarget.texture;

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.01, 500);
    camera.position.set(2, 1.6, 3.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 1.4;
    controlsRef.current = controls;

    const key = new THREE.DirectionalLight('#fffdf8', 2.4);
    key.position.set(25, 35, 30);
    const fill = new THREE.DirectionalLight('#d8e8ff', 1.25);
    fill.position.set(-25, 12, -20);
    const backKey = new THREE.DirectionalLight('#fff8ec', 1.8);
    backKey.position.set(10, 18, -32);
    const rim = new THREE.DirectionalLight('#b8d2ff', 1.4);
    rim.position.set(-10, -18, 22);
    scene.add(key, fill, backKey, rim, new THREE.AmbientLight('#ffffff', 0.18));

    let composer: EffectComposer | null = null;
    let renderTarget: THREE.WebGLRenderTarget | null = null;
    try {
      const pixelRatio = Math.min(window.devicePixelRatio, isMobileViewport ? 1.25 : 2);
      renderTarget = new THREE.WebGLRenderTarget(
        Math.max(1, Math.floor(width * pixelRatio)),
        Math.max(1, Math.floor(height * pixelRatio)),
        { type: THREE.HalfFloatType, samples: !isMobileViewport && renderer.capabilities.isWebGL2 ? 4 : 0 },
      );
      composer = new EffectComposer(renderer, renderTarget);
      composer.setPixelRatio(pixelRatio);
      composer.setSize(width, height);
      composer.addPass(new RenderPass(scene, camera));
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(width, height), 0.24, 0.32, 1.08));
      composer.addPass(new OutputPass());
    } catch {
      composer = null;
      renderTarget?.dispose();
      renderTarget = null;
    }

    const metalOverrideMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(ALLOYS[alloy] ?? '#e5c15f'),
      metalness: 0.98,
      roughness: 0.1,
      clearcoat: 0.3,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.5,
      side: THREE.DoubleSide,
      wireframe,
    });

    let contactShadow: { mesh: THREE.Mesh; dispose: () => void } | null = null;
    let alive = true;
    const loader = new GLTFLoader();

    loader.load(
      glbUrl,
      gltf => {
        if (!alive) return;
        const root = gltf.scene;
        rootRef.current = root;

        root.traverse(obj => {
          if (!(obj instanceof THREE.Mesh)) return;
          if (!obj.geometry.attributes.normal) {
            obj.geometry.computeVertexNormals();
          }
          const existingMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          const matName = existingMat?.name ?? '';
          const isDiamond = obj.name.startsWith('white_diamonds_') || matName.startsWith('RealDiamond_');
          const isColoredGem = obj.name.startsWith('colored_gemstones_') || matName.startsWith('RealGemstone_');

          if (isDiamond || isColoredGem) {
            const baseCol =
              existingMat instanceof THREE.MeshStandardMaterial && existingMat.color
                ? existingMat.color.clone()
                : new THREE.Color('#f8fcff');
            const gemMap =
              isColoredGem && existingMat instanceof THREE.MeshStandardMaterial && existingMat.map
                ? existingMat.map
                : null;
            obj.material = new THREE.MeshPhysicalMaterial({
              map: gemMap,
              color: isDiamond || gemMap ? new THREE.Color('#ffffff') : baseCol,
              metalness: 0.0,
              roughness: isDiamond ? 0.012 : 0.025,
              ior: 2.417,
              transmission: isDiamond ? 0.9 : gemMap ? 0.42 : 0.85,
              thickness: 1.6,
              reflectivity: 1.0,
              clearcoat: 1.0,
              clearcoatRoughness: 0.015,
              envMapIntensity: isDiamond ? 3.4 : 2.6,
              specularIntensity: 1.0,
              attenuationColor: isDiamond ? new THREE.Color('#f4f9ff') : baseCol,
              attenuationDistance: isDiamond ? 6.0 : 2.2,
              side: THREE.DoubleSide,
              wireframe,
            });
          } else if (
            alloy === 'Original PBR' &&
            existingMat instanceof THREE.MeshStandardMaterial &&
            existingMat.map
          ) {
            obj.material = new THREE.MeshPhysicalMaterial({
              map: existingMat.map,
              color: new THREE.Color('#ffffff'),
              roughnessMap: existingMat.roughnessMap ?? null,
              normalMap: existingMat.normalMap ?? null,
              normalScale: existingMat.normalMap ? new THREE.Vector2(0.35, 0.35) : new THREE.Vector2(1, 1),
              metalness: 0.96,
              roughness: existingMat.roughnessMap ? 0.22 : 0.11,
              clearcoat: 0.28,
              clearcoatRoughness: 0.06,
              envMapIntensity: 1.5,
              side: THREE.DoubleSide,
              wireframe,
            });
          } else {
            obj.material = metalOverrideMat;
          }
        });

        const box = new THREE.Box3().setFromObject(root);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        root.position.sub(center);
        scene.add(root);

        if (onMetalVolumeCm3 || onGemBomComputed) {
          root.updateMatrixWorld(true);
          let rawMetalVol = 0;
          const gemMeshes: GemMeshInput[] = [];
          const tmpV = new THREE.Vector3();
          root.traverse(obj => {
            if (!(obj instanceof THREE.Mesh)) return;
            const m = Array.isArray(obj.material) ? obj.material[0] : obj.material;
            const mName = m?.name ?? '';
            const isDiamond =
              obj.name.startsWith('white_diamonds_') || mName.startsWith('RealDiamond_');
            const isColored =
              obj.name.startsWith('colored_gemstones_') || mName.startsWith('RealGemstone_');
            const posAttr = obj.geometry.attributes.position;
            if (!posAttr) return;

            if (!isDiamond && !isColored) {
              const worldScale = new THREE.Vector3();
              obj.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), worldScale);
              const volScale = Math.abs(worldScale.x * worldScale.y * worldScale.z);
              rawMetalVol += computeGeometryVolume(obj.geometry) * (volScale > 1e-9 ? volScale : 1);
            } else if (onGemBomComputed) {
              // Transform local vertex positions into WORLD space to match `size` and `mmPerUnit`
              const count = posAttr.count;
              const worldPositions = new Float32Array(count * 3);
              for (let i = 0; i < count; i++) {
                tmpV.fromBufferAttribute(posAttr, i).applyMatrix4(obj.matrixWorld);
                worldPositions[i * 3] = tmpV.x;
                worldPositions[i * 3 + 1] = tmpV.y;
                worldPositions[i * 3 + 2] = tmpV.z;
              }
              const idxArr = obj.geometry.index?.array;
              const indices =
                idxArr instanceof Uint32Array || idxArr instanceof Uint16Array ? idxArr : null;
              gemMeshes.push({
                layer: isDiamond ? 'white_diamond' : 'colored_gem',
                positions: worldPositions,
                indices,
              });
            }
          });
          const maxSpan = Math.max(size.x, size.y, size.z, 0.01);
          const mmPerUnit = (ringDiameterMm * 1.28) / maxSpan;
          const volCm3 = (rawMetalVol * Math.pow(mmPerUnit, 3)) / 1000.0;
          const safeVol = volCm3 > 0.05 ? volCm3 : 0.34;
          if (onMetalVolumeCm3) onMetalVolumeCm3(safeVol);
          if (onGemBomComputed) {
            const bom = analyzeGemMeshesToBom({
              gemMeshes,
              mmPerUnit,
              overallDimensionsMm: {
                widthMm: Math.round(size.x * mmPerUnit * 100) / 100,
                heightMm: Math.round(size.y * mmPerUnit * 100) / 100,
                depthMm: Math.round(size.z * mmPerUnit * 100) / 100,
              },
              metalVolumeCm3: safeVol,
              hints: bomHints ?? {
                mainShape: 'Keep Original',
                mainSize: 'Keep Original',
                mainColor: 'Keep Original',
                sideShape: 'Keep Original',
                sideSize: 'Keep Original',
                sideColor: 'Keep Original',
                metal: 'Keep Original',
              },
            });
            onGemBomComputed(bom);
          }
        }

        contactShadow = createStudioContactShadow(Math.max(size.x, size.z) * 0.55);
        contactShadow.mesh.position.set(0, box.min.y - center.y - size.y * 0.06, 0);
        scene.add(contactShadow.mesh);

        const maxExtent = Math.max(size.length(), 0.2);
        const dist = maxExtent * 1.45;
        camera.near = Math.max(maxExtent * 0.005, 0.005);
        camera.far = Math.max(maxExtent * 60, 500);
        camera.updateProjectionMatrix();
        camera.position.set(dist * 0.55, dist * 0.42, dist * 0.85);
        controls.target.set(0, 0, 0);
        controls.update();

        setModelLoading(false);
      },
      undefined,
      err => {
        if (!alive) return;
        setModelLoading(false);
        setLoadError(err instanceof Error ? err.message : 'Unable to load 3D model.');
      },
    );

    let raf = 0;
    let isTabHidden = document.hidden;
    const tick = () => {
      if (!alive || isTabHidden) return;
      raf = requestAnimationFrame(tick);
      controls.update();
      if (composer) composer.render();
      else renderer.render(scene, camera);
    };
    const onVisibility = () => {
      isTabHidden = document.hidden;
      if (!isTabHidden && alive) {
        cancelAnimationFrame(raf);
        tick();
      } else {
        cancelAnimationFrame(raf);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    if (!isTabHidden) tick();

    const onResize = () => {
      if (!el) return;
      const w = Math.max(el.clientWidth, 280);
      const h = Math.max(el.clientHeight, 300);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer?.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      contactShadow?.dispose();
      studioEnvTarget.dispose();
      composer?.dispose();
      renderTarget?.dispose();
      metalOverrideMat.dispose();
      renderer.dispose();
      rootRef.current = null;
      controlsRef.current = null;
    };
  }, [glbUrl, alloy]);

  return (
    <div className="bespoke-viewer-shell">
      <div className="bespoke-viewer-header">
        <div className="bespoke-viewer-title">
          <Sparkles size={15} color="#E6C16A" />
          <span>{title}</span>
          {referenceCode && <span className="bespoke-viewer-pill">{referenceCode}</span>}
        </div>

        <div className="bespoke-viewer-controls">
          <select
            className="bespoke-viewer-select"
            value={alloy}
            onChange={e => setAlloy(e.target.value)}
            aria-label="Metal finish preview"
          >
            {Object.keys(ALLOYS).map(name => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>

          <button
            type="button"
            className={`bespoke-viewer-icon-btn ${autoRotate ? 'active' : ''}`}
            onClick={() => setAutoRotate(v => !v)}
            title="Toggle Auto-Rotate"
          >
            <RotateCw size={14} />
          </button>

          <button
            type="button"
            className={`bespoke-viewer-icon-btn ${wireframe ? 'active' : ''}`}
            onClick={() => setWireframe(v => !v)}
            title="Toggle Wireframe"
          >
            <Grid3X3 size={14} />
          </button>

          {glbUrl && showGlbDownload && (
            <a
              href={glbUrl}
              download={`${referenceCode || 'lumiere-bespoke'}.glb`}
              className="bespoke-viewer-action-btn"
            >
              <Download size={13} />
              .GLB
            </a>
          )}

          {glbUrl && onDownloadCadZip && (
            <button
              type="button"
              className="bespoke-viewer-action-btn"
              disabled={downloadingCad}
              onClick={onDownloadCadZip}
            >
              {downloadingCad ? <Loader2 size={13} className="bespoke-spin" /> : <Package size={13} />}
              {downloadingCad ? 'Building CAD…' : 'CAD Pack (.ZIP)'}
            </button>
          )}
        </div>
      </div>

      <div className="bespoke-viewer-stage">
        <div ref={mountRef} className="bespoke-viewer-canvas" />

        {!glbUrl && !loadingLabel && (
          <div className="bespoke-viewer-overlay">
            <Sparkles size={28} color="#E6C16A" />
            <h3>Interactive 3D Jewelry Atelier</h3>
            <p>{emptyHint}</p>
          </div>
        )}

        {(loadingLabel || modelLoading) && (
          <div className="bespoke-viewer-overlay">
            <Loader2 size={28} color="#E6C16A" className="bespoke-spin" />
            <h3>{loadingLabel || 'Loading Real-Diamond 3D Studio…'}</h3>
            {typeof progressPct === 'number' && (
              <>
                <div className="bespoke-progress-bar">
                  <div
                    className="bespoke-progress-fill"
                    style={{ width: `${Math.min(100, Math.max(4, progressPct))}%` }}
                  />
                </div>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#F4D993' }}>{progressPct}%</span>
              </>
            )}
          </div>
        )}

        {loadError && (
          <div className="bespoke-viewer-overlay">
            <p style={{ color: '#FCA5A5' }}>{loadError}</p>
          </div>
        )}
      </div>
    </div>
  );
}
