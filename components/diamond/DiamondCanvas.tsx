'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';

import { FlareShader, stoneVertex, stoneFragment } from '@/lib/three/shaders';
import { hullPlanes } from '@/lib/three/hullPlanes';
import { getHullVerticesAndEdges, sliceConvex, createShardBufferGeometry } from '@/lib/three/sliceConvex';

interface DiamondCanvasProps {
  activeAuthMode: 'signup' | 'login' | null;
  onProgressUpdate?: (
    p: number,
    currentAuthAssembly: number,
    isInteracting: boolean,
    dragDim: number
  ) => void;
}

interface Shard {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  restPosition: THREE.Vector3;
  explosionVector: THREE.Vector3;
  tumbleAxis: THREE.Vector3;
}

type VisualPhase = 'solid' | 'blend' | 'shards';

export default function DiamondCanvas({
  activeAuthMode,
  onProgressUpdate,
}: DiamondCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const activeAuthModeRef = useRef(activeAuthMode);
  activeAuthModeRef.current = activeAuthMode;

  const onProgressUpdateRef = useRef(onProgressUpdate);
  onProgressUpdateRef.current = onProgressUpdate;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let isMobile = window.innerWidth <= 768;
    let adaptiveLowDpr = false;
    const getTargetDpr = (lowPower: boolean) =>
      Math.min(window.devicePixelRatio || 1, lowPower ? 1.0 : 1.5);

    // 1. Setup Three.js Scene, Camera, Renderer (FXAA handles AA on post-process quad)
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x06080c);

    const camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 0.05, 50);
    camera.position.set(0, 0, isMobile ? 6.2 : 4.4);

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(getTargetDpr(false));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.82;
    container.appendChild(renderer.domElement);

    // 2. OrbitControls (Left Drag: 360° Free Inspection)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enableZoom = false; // Dedicated scroll wheel for shattering
    controls.enablePan = false;
    controls.rotateSpeed = 0.85;
    controls.saveState();

    let isUserInteracting = false;
    controls.addEventListener('start', () => { isUserInteracting = true; });
    controls.addEventListener('end', () => { isUserInteracting = false; });

    const handleDblClick = () => {
      controls.reset();
    };
    window.addEventListener('dblclick', handleDblClick);

    // 3. Directional Lights
    const keyLight = new THREE.DirectionalLight(0xffffff, 0.55);
    keyLight.position.set(3, 5, 2);
    const rimLight = new THREE.DirectionalLight(0xffffff, 0.28);
    rimLight.position.set(-3, 2, -3);
    const frontLight = new THREE.DirectionalLight(0xffffff, 0.45);
    frontLight.position.set(0, 2, 4);
    scene.add(keyLight, rimLight, frontLight);

    // 4. Diamond Pivot and Spinner
    const diamondPivot = new THREE.Group();
    scene.add(diamondPivot);
    diamondPivot.rotation.x = Math.PI / 2; // Initial top-down orientation

    const diamondSpinner = new THREE.Group();
    diamondPivot.add(diamondSpinner);

    let solidDiamondMesh: THREE.Mesh | null = null;
    let solidMaterial: THREE.ShaderMaterial | null = null;
    const shardsGroup = new THREE.Group();
    diamondSpinner.add(shardsGroup);
    shardsGroup.visible = false;
    const shards: Shard[] = [];

    // Helper to create raytracing stone material
    let envTexture: THREE.DataTexture | null = null;
    let envTarget: THREE.WebGLRenderTarget | null = null;
    const invModel = new THREE.Matrix4();

    function setupStoneBeforeRender(mesh: THREE.Mesh, material: THREE.ShaderMaterial) {
      mesh.onBeforeRender = () => {
        invModel.copy(mesh.matrixWorld).invert();
        material.uniforms.uLocalCam.value.copy(camera.position).applyMatrix4(invModel);
        const m = material.uniforms.uEnvRot.value.setFromMatrix4(mesh.matrixWorld).elements;
        for (let c = 0; c < 9; c += 3) {
          const l = Math.hypot(m[c], m[c + 1], m[c + 2]) || 1;
          m[c] /= l;
          m[c + 1] /= l;
          m[c + 2] /= l;
        }
      };
    }

    function createStoneMaterial(
      planesData: Float32Array,
      planeCount: number,
      exactEntry: boolean,
      maxBounces: number
    ) {
      const uniforms = {
        uEnvironment: { value: envTexture },
        uLocalCam: { value: new THREE.Vector3() },
        uEnvRot: { value: new THREE.Matrix3() },
        uIor: { value: 2.42 },
        uDispersion: { value: 0.38 },
        uExposure: { value: 0.98 },
        uContrast: { value: 0.96 },
        uHighlight: { value: 0.95 },
        uExactEntry: { value: exactEntry ? 1.0 : 0.0 },
        uMaxBounces: { value: maxBounces },
        uPlaneCount: { value: planeCount },
        uPlanes: { value: planesData },
        uOpacity: { value: 1.0 },
        uColorTint: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
      };

      return new THREE.ShaderMaterial({
        vertexShader: stoneVertex,
        fragmentShader: stoneFragment,
        uniforms,
        side: THREE.FrontSide,
        depthTest: true,
        depthWrite: true,
        transparent: false,
      });
    }

    // 5. HDR Post-Processing Pipeline
    const hdrTarget = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      stencilBuffer: false,
    });
    const composer = new EffectComposer(renderer, hdrTarget);
    composer.addPass(new RenderPass(scene, camera));

    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.22, 0.2, 1.5);
    composer.addPass(bloom);

    const flare = new ShaderPass(FlareShader);
    composer.addPass(flare);
    composer.addPass(new OutputPass());

    const fxaa = new ShaderPass(FXAAShader);
    composer.addPass(fxaa);

    // 6. Load Afrikaans Church HDR Environment Texture asynchronously (avoids 563KB Base64 JS parse!)
    const rgbeLoader = new RGBELoader();
    rgbeLoader.load('/textures/church.hdr', (loadedHdr) => {
      if (disposed) {
        loadedHdr.dispose();
        return;
      }
      envTexture = loadedHdr;
      envTexture.mapping = THREE.EquirectangularReflectionMapping;
      envTexture.minFilter = THREE.LinearFilter;
      envTexture.magFilter = THREE.LinearFilter;
      envTexture.needsUpdate = true;

      const pmrem = new THREE.PMREMGenerator(renderer);
      envTarget = pmrem.fromEquirectangular(envTexture);
      scene.environment = envTarget.texture;
      pmrem.dispose();

      // Bind loaded HDR texture to any stone/shard materials created before HDR finished downloading
      if (solidMaterial) {
        solidMaterial.uniforms.uEnvironment.value = envTexture;
        solidMaterial.needsUpdate = true;
      }
      for (const s of shards) {
        s.material.uniforms.uEnvironment.value = envTexture;
        s.material.needsUpdate = true;
      }
    });

    // State flags for dirty-checked updates
    let lastVisualPhase: VisualPhase | null = null;
    let lastShardEaseP = -1;
    let shardsTransformDirty = true;
    let solidColorDirty = true;
    let shardsColorDirty = true;

    // Load Math Diamond Geometry asynchronously from public/models/math-diamond.glb
    const gltfLoader = new GLTFLoader();
    gltfLoader.load('/models/math-diamond.glb', (gltf) => {
      if (disposed) return;

      const loadedMesh = gltf.scene.children[0] as THREE.Mesh;
      const pos = loadedMesh.geometry.getAttribute('position');
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < pos.count; i++) {
        pts.push(new THREE.Vector3().fromBufferAttribute(pos, i));
      }

      // Build Solid Unbroken Math Diamond (exact hull entry + 5 internal bounces)
      const solidPlanes = hullPlanes(pts);
      solidMaterial = createStoneMaterial(solidPlanes.data, solidPlanes.count, true, 5);
      solidDiamondMesh = new THREE.Mesh(loadedMesh.geometry.clone(), solidMaterial);
      setupStoneBeforeRender(solidDiamondMesh, solidMaterial);
      diamondSpinner.add(solidDiamondMesh);

      // Slice Math Diamond into Well-Formed Crystalline Shards
      const cuts = [
        { n: new THREE.Vector3(1, 0.25, 0.15).normalize(), d: 0.05 },
        { n: new THREE.Vector3(-0.2, 1, 0.25).normalize(), d: -0.06 },
        { n: new THREE.Vector3(0.25, -0.35, 1).normalize(), d: 0.02 },
        { n: new THREE.Vector3(-0.7, -0.5, 0.6).normalize(), d: 0.08 },
        { n: new THREE.Vector3(-0.9, 0.8, -0.6).normalize(), d: -0.12 },
      ];

      let polyhedra = [pts];
      for (const c of cuts) {
        const next: THREE.Vector3[][] = [];
        for (const p of polyhedra) {
          const { verts, edges } = getHullVerticesAndEdges(p);
          const res = sliceConvex(verts, edges, c.n, c.d);
          if (res) {
            next.push(res[0]);
            next.push(res[1]);
          } else {
            next.push(p);
          }
        }
        polyhedra = next;
      }

      polyhedra.forEach((shardPts, idx) => {
        if (!shardPts || shardPts.length < 4) return;
        const center = new THREE.Vector3();
        for (const p of shardPts) center.add(p);
        center.divideScalar(shardPts.length);

        const centeredPts = shardPts.map((p) => p.clone().sub(center));
        const shardGeom = createShardBufferGeometry(centeredPts);
        const posAttr = shardGeom.getAttribute('position');
        if (!posAttr || posAttr.count < 3) {
          shardGeom.dispose();
          return;
        }
        const planes = hullPlanes(centeredPts);
        if (!planes || planes.count < 4) {
          shardGeom.dispose();
          return;
        }
        // Shards are flat convex hulls: rasterized surface entry + 3 internal bounces
        const shardMat = createStoneMaterial(planes.data, planes.count, false, 3);

        const shardMesh = new THREE.Mesh(shardGeom, shardMat);
        shardMesh.position.copy(center);
        setupStoneBeforeRender(shardMesh, shardMat);

        const expDir = center.clone().normalize();
        const speedFactor = 0.85 + (Math.sin(idx * 3.7) * 0.5 + 0.5) * 0.8;
        const tumble = new THREE.Vector3(
          Math.sin(idx * 2.3) * 3.5,
          Math.cos(idx * 1.7) * 3.5,
          Math.sin(idx * 4.1) * 3.5
        );

        shards.push({
          mesh: shardMesh,
          material: shardMat,
          restPosition: center.clone(),
          explosionVector: expDir.multiplyScalar(speedFactor),
          tumbleAxis: tumble,
        });

        shardsGroup.add(shardMesh);
      });

      // Dispose source GLTF geometry after cloning
      loadedMesh.geometry.dispose();

      // Pre-compile all shard shaders & warm GPU pipelines upfront to eliminate first-scroll hitch
      solidDiamondMesh.visible = true;
      shardsGroup.visible = true;
      renderer.compile(scene, camera);
      shardsGroup.visible = false;
      lastVisualPhase = null;
      shardsTransformDirty = true;
      solidColorDirty = true;
      shardsColorDirty = true;
    });

    // 7. Normalized Scroll & Keyboard Controller (Mouse Wheel, Precision Trackpad, Firefox/Chrome)
    let targetProgress = 0.0;
    let currentProgress = 0.0;

    const handleWheel = (e: WheelEvent) => {
      if (activeAuthModeRef.current !== null) return;
      e.preventDefault();
      let rawDelta = e.deltaY;
      if (e.deltaMode === 1) rawDelta *= 32; // DOM_DELTA_LINE
      else if (e.deltaMode === 2) rawDelta *= window.innerHeight * 0.85; // DOM_DELTA_PAGE
      const clamped = Math.sign(rawDelta) * Math.min(Math.abs(rawDelta), 110);
      targetProgress = Math.min(Math.max(targetProgress + clamped * 0.00105, 0), 1);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (activeAuthModeRef.current !== null) return;
      if (e.key === 'ArrowDown') {
        targetProgress = Math.min(targetProgress + 0.08, 1);
      } else if (e.key === 'PageDown') {
        targetProgress = Math.min(targetProgress + 0.18, 1);
      } else if (e.key === 'ArrowUp') {
        targetProgress = Math.max(targetProgress - 0.08, 0);
      } else if (e.key === 'PageUp') {
        targetProgress = Math.max(targetProgress - 0.18, 0);
      }
    };

    window.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('keydown', handleKeyDown);

    // 8. Dynamic Colors & Auth Lateral Positioning
    const COLOR_WHITE = new THREE.Vector3(1.0, 1.0, 1.0);
    const COLOR_GOLD = new THREE.Vector3(1.42, 1.05, 0.38);
    const COLOR_BLUE = new THREE.Vector3(0.38, 0.82, 1.55);

    let targetDiamondX = 0.0;
    let currentDiamondX = 0.0;
    let currentAuthAssembly = 0.0;
    let currentDragDim = 1.0;
    const targetDiamondColor = COLOR_WHITE.clone();
    const currentDiamondColor = COLOR_WHITE.clone();
    const lastSyncedColor = new THREE.Vector3(-1, -1, -1);
    let currentPivotRotX = Math.PI / 2;

    const maxExplosionDistance = 2.4;

    // 9. Resize & Adaptive Resolution Handler
    const applyResolution = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      isMobile = w <= 768;
      const dpr = getTargetDpr(adaptiveLowDpr);
      const pixelW = Math.max(1, Math.round(w * dpr));
      const pixelH = Math.max(1, Math.round(h * dpr));

      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h);
      composer.setPixelRatio(dpr);
      composer.setSize(w, h);
      // Half-resolution bloom preserves soft glow at 4x lower fill-rate
      bloom.setSize(Math.max(1, Math.floor(pixelW * 0.5)), Math.max(1, Math.floor(pixelH * 0.5)));
      flare.material.uniforms.uTexel.value.set(1 / pixelW, 1 / pixelH);
      fxaa.material.uniforms.resolution.value.set(1 / pixelW, 1 / pixelH);
    };
    window.addEventListener('resize', applyResolution);
    applyResolution();

    // 10. Frame-Rate Independent Animation Loop
    let animationFrameId = 0;
    let lastTime = performance.now();
    let isTabHidden = document.hidden;
    let avgFrameMs = 16.6;
    let slowFrames = 0;

    // UI sync dirty-check cache
    let hasSyncedUiOnce = false;
    let lastUiP = -1;
    let lastUiAuth = -1;
    let lastUiDragDim = -1;
    let lastUiInteracting = false;
    let lastUiMode: 'signup' | 'login' | null = null;

    function animate(now: number) {
      if (disposed || isTabHidden) return;
      animationFrameId = requestAnimationFrame(animate);

      const rawMs = now - lastTime;
      lastTime = now;
      const dt = Math.min(Math.max(rawMs / 1000, 0.001), 0.05);

      // One-time adaptive DPR step-down on integrated GPUs if shattering drops below ~43 FPS
      if (
        !adaptiveLowDpr &&
        shardsGroup.visible &&
        (window.devicePixelRatio || 1) > 1.05 &&
        rawMs > 0 &&
        rawMs < 100
      ) {
        avgFrameMs = avgFrameMs * 0.9 + rawMs * 0.1;
        if (avgFrameMs > 23) {
          slowFrames++;
          if (slowFrames >= 18) {
            adaptiveLowDpr = true;
            applyResolution();
          }
        } else if (slowFrames > 0) {
          slowFrames--;
        }
      }

      controls.update();

      // Frame-rate independent exponential smoothing (consistent feel at 60/90/120/144Hz)
      const damp = (rate: number) => 1 - Math.exp(-rate * dt);

      const pDiff = targetProgress - currentProgress;
      currentProgress = Math.abs(pDiff) < 0.0001 ? targetProgress : currentProgress + pDiff * damp(6.5);
      const p = currentProgress;

      // Update Auth Mode Target States
      const mode = activeAuthModeRef.current;
      const authAssemblyTarget = mode !== null ? 1.0 : 0.0;
      const authDiff = authAssemblyTarget - currentAuthAssembly;
      currentAuthAssembly =
        Math.abs(authDiff) < 0.0001 ? authAssemblyTarget : currentAuthAssembly + authDiff * damp(5.4);

      const dragTarget = isUserInteracting ? 0.35 : 1.0;
      const dragDiff = dragTarget - currentDragDim;
      currentDragDim =
        Math.abs(dragDiff) < 0.0005 ? dragTarget : currentDragDim + dragDiff * damp(9.0);

      if (mode === 'signup') {
        targetDiamondX = isMobile ? 0 : -1.02;
        targetDiamondColor.copy(COLOR_GOLD);
      } else if (mode === 'login') {
        targetDiamondX = isMobile ? 0 : 1.02;
        targetDiamondColor.copy(COLOR_BLUE);
      } else {
        targetDiamondX = 0.0;
        targetDiamondColor.copy(COLOR_WHITE);
      }

      // Smooth horizontal shift
      const xDiff = targetDiamondX - currentDiamondX;
      currentDiamondX = Math.abs(xDiff) < 0.0002 ? targetDiamondX : currentDiamondX + xDiff * damp(4.8);
      diamondPivot.position.x = currentDiamondX;

      // Smooth pivot tilt
      const targetPivotRotX = mode !== null ? Math.PI / 2 - 0.42 : Math.PI / 2;
      const rotDiff = targetPivotRotX - currentPivotRotX;
      currentPivotRotX =
        Math.abs(rotDiff) < 0.0002 ? targetPivotRotX : currentPivotRotX + rotDiff * damp(3.8);
      diamondPivot.rotation.x = currentPivotRotX;

      // Smooth gemstone color shift
      if (currentDiamondColor.distanceToSquared(targetDiamondColor) > 1e-7) {
        currentDiamondColor.lerp(targetDiamondColor, damp(3.5));
      } else {
        currentDiamondColor.copy(targetDiamondColor);
      }

      // Effective p: glides to 0 when auth is active
      const effectiveP = p * (1.0 - currentAuthAssembly);

      // Notify parent component only when visual UI values actually change
      if (
        onProgressUpdateRef.current &&
        (!hasSyncedUiOnce ||
          Math.abs(p - lastUiP) > 0.0002 ||
          Math.abs(currentAuthAssembly - lastUiAuth) > 0.0002 ||
          Math.abs(currentDragDim - lastUiDragDim) > 0.0005 ||
          isUserInteracting !== lastUiInteracting ||
          mode !== lastUiMode)
      ) {
        hasSyncedUiOnce = true;
        lastUiP = p;
        lastUiAuth = currentAuthAssembly;
        lastUiDragDim = currentDragDim;
        lastUiInteracting = isUserInteracting;
        lastUiMode = mode;
        onProgressUpdateRef.current(p, currentAuthAssembly, isUserInteracting, currentDragDim);
      }

      // Optical Crossfade between Solid Diamond & Shards (state-transition cached)
      if (solidDiamondMesh && solidMaterial) {
        if (effectiveP <= 0.006) {
          if (lastVisualPhase !== 'solid') {
            solidDiamondMesh.visible = true;
            solidMaterial.transparent = false;
            solidMaterial.depthWrite = true;
            solidMaterial.uniforms.uOpacity.value = 1.0;
            shardsGroup.visible = false;
            lastVisualPhase = 'solid';
          }
        } else if (effectiveP >= 0.045) {
          if (lastVisualPhase !== 'shards') {
            solidDiamondMesh.visible = false;
            shardsGroup.visible = true;
            for (let i = 0; i < shards.length; i++) {
              const sMat = shards[i].material;
              sMat.transparent = false;
              sMat.depthWrite = true;
              sMat.uniforms.uOpacity.value = 1.0;
            }
            lastVisualPhase = 'shards';
          }
        } else {
          const blend = (effectiveP - 0.006) / (0.045 - 0.006);
          const solidAlpha = Math.cos(blend * Math.PI * 0.5);
          const shardsAlpha = Math.sin(blend * Math.PI * 0.5);

          if (lastVisualPhase !== 'blend') {
            solidDiamondMesh.visible = true;
            solidMaterial.transparent = true;
            solidMaterial.depthWrite = false;
            shardsGroup.visible = true;
            for (let i = 0; i < shards.length; i++) {
              const sMat = shards[i].material;
              sMat.transparent = true;
              sMat.depthWrite = true;
            }
            lastVisualPhase = 'blend';
          }

          solidMaterial.uniforms.uOpacity.value = solidAlpha;
          for (let i = 0; i < shards.length; i++) {
            shards[i].material.uniforms.uOpacity.value = shardsAlpha;
          }
        }
      }

      // Visibility-gated, dirty-checked color uniform sync
      const colorChanged = currentDiamondColor.distanceToSquared(lastSyncedColor) > 1e-8;
      if (colorChanged) {
        solidColorDirty = true;
        shardsColorDirty = true;
        lastSyncedColor.copy(currentDiamondColor);
      }
      if (solidDiamondMesh?.visible && solidMaterial && solidColorDirty) {
        solidMaterial.uniforms.uColorTint.value.copy(currentDiamondColor);
        solidColorDirty = false;
      }
      if (shardsGroup.visible && shardsColorDirty) {
        for (let i = 0; i < shards.length; i++) {
          shards[i].material.uniforms.uColorTint.value.copy(currentDiamondColor);
        }
        shardsColorDirty = false;
      }

      // Visibility-gated, dirty-checked Seamless Diamond Assembly & Shatter
      if (shardsGroup.visible) {
        const pShatter = Math.max(0, (effectiveP - 0.015) / 0.985);
        const easeP = Math.pow(pShatter, 1.55);

        if (shardsTransformDirty || Math.abs(easeP - lastShardEaseP) > 1e-5) {
          const dist = maxExplosionDistance * easeP;
          const rotScale = easeP * Math.PI;
          for (let i = 0; i < shards.length; i++) {
            const s = shards[i];
            s.mesh.position.set(
              s.restPosition.x + s.explosionVector.x * dist,
              s.restPosition.y + s.explosionVector.y * dist,
              s.restPosition.z + s.explosionVector.z * dist
            );
            s.mesh.rotation.set(
              s.tumbleAxis.x * rotScale,
              s.tumbleAxis.y * rotScale,
              s.tumbleAxis.z * rotScale
            );
          }
          lastShardEaseP = easeP;
          shardsTransformDirty = false;
        }
      }

      // Frame-rate independent ambient spin
      const spinFactor = Math.max(0, 1 - effectiveP * 12);
      if (!isUserInteracting) {
        if (mode !== null) {
          diamondSpinner.rotation.y += 0.21 * dt;
        } else if (spinFactor > 0.001) {
          diamondSpinner.rotation.y += 0.108 * dt * spinFactor;
        }
      }

      composer.render();
    }

    const handleVisibilityChange = () => {
      isTabHidden = document.hidden;
      if (isTabHidden) {
        cancelAnimationFrame(animationFrameId);
      } else if (!disposed) {
        lastTime = performance.now();
        animationFrameId = requestAnimationFrame(animate);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (!isTabHidden) {
      animationFrameId = requestAnimationFrame(animate);
    }

    // Cleanup all GPU resources & listeners cleanly
    return () => {
      disposed = true;
      cancelAnimationFrame(animationFrameId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', applyResolution);
      window.removeEventListener('dblclick', handleDblClick);

      if (solidDiamondMesh) {
        solidDiamondMesh.geometry.dispose();
      }
      if (solidMaterial) {
        solidMaterial.dispose();
      }
      for (let i = 0; i < shards.length; i++) {
        shards[i].mesh.geometry.dispose();
        shards[i].material.dispose();
      }
      envTexture?.dispose();
      envTarget?.dispose();
      bloom.dispose();
      flare.dispose();
      fxaa.dispose();
      composer.dispose();
      hdrTarget.dispose();
      controls.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div id="canvas-container" ref={containerRef} />;
}
