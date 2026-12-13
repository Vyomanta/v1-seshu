'use client';

import React, { useState, useRef, useEffect } from 'react';
import dynamic from 'next/dynamic';

import BrandHeader from '@/components/brand/BrandHeader';
import BrandHero from '@/components/brand/BrandHero';
import AppShowcase from '@/components/showcase/AppShowcase';
import AuthPanels from '@/components/auth/AuthPanels';
import ProgressBar from '@/components/ui/ProgressBar';
import HudHint from '@/components/ui/HudHint';

// Dynamically import Three.js Canvas to avoid SSR conflicts
const DiamondCanvas = dynamic(() => import('@/components/diamond/DiamondCanvas'), {
  ssr: false,
});

export default function Home() {
  const [activeAuthMode, setActiveAuthMode] = useState<'signup' | 'login' | null>(null);

  // Auto-open auth panel if redirected from middleware (?auth=login or ?auth=signup)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authParam = params.get('auth');
    if (authParam === 'login' || authParam === 'signup') {
      setActiveAuthMode(authParam);
    }
  }, []);

  const heroRef = useRef<HTMLDivElement>(null);
  const showcaseRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const hudHintRef = useRef<HTMLDivElement>(null);

  // Close auth modal on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && activeAuthMode !== null) {
        setActiveAuthMode(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeAuthMode]);

  const handleProgressUpdate = (
    p: number,
    currentAuthAssembly: number,
    isInteracting: boolean,
    dragDim = isInteracting ? 0.35 : 1.0
  ) => {
    // 1. Minimal Progress Bar (GPU-composited scaleX — zero layout reflow)
    if (progressBarRef.current) {
      progressBarRef.current.style.transform = `scaleX(${p.toFixed(4)})`;
    }

    // 2. Brand Hero: dissolves as diamond shatters or when auth is open
    if (heroRef.current) {
      const shatterFade = Math.max(0, 1 - p * 4.2);
      const authDim = 1.0 - currentAuthAssembly;
      const opacity = shatterFade * dragDim * authDim;
      heroRef.current.style.opacity = opacity.toFixed(3);
      heroRef.current.style.transform = `translate3d(-50%, -50%, 0) scale(${(1 + p * 0.12).toFixed(4)})`;
    }

    // 3. App Showcase: emerges as diamond breaks, dissolves when auth is open
    if (showcaseRef.current) {
      const appProgress = Math.min(Math.max((p - 0.15) / 0.48, 0), 1);
      const displayProgress = appProgress * (1.0 - currentAuthAssembly);
      showcaseRef.current.style.opacity = displayProgress.toFixed(3);
      showcaseRef.current.style.transform = `translate3d(-50%, -50%, 0) scale(${(0.92 + appProgress * 0.08).toFixed(4)})`;
      const nextPointerEvents =
        displayProgress > 0.35 && activeAuthMode === null ? 'auto' : 'none';
      if (showcaseRef.current.style.pointerEvents !== nextPointerEvents) {
        showcaseRef.current.style.pointerEvents = nextPointerEvents;
      }
    }

    // 4. HUD Hint: fades when shattering begins or when auth is open
    if (hudHintRef.current) {
      const hintOpacity = Math.max(0, 1 - p * 3.5) * (1.0 - currentAuthAssembly);
      hudHintRef.current.style.opacity = (hintOpacity * 0.45).toFixed(3);
    }
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#06080c]">
      {/* 3D Raytraced Math Diamond Canvas */}
      <DiamondCanvas
        activeAuthMode={activeAuthMode}
        onProgressUpdate={handleProgressUpdate}
      />

      {/* Brand Navigation Header */}
      <BrandHeader />

      {/* Initial Hero Brand Presentation (Top View of Solitaire) */}
      <BrandHero ref={heroRef} />

      {/* App Showcase Editorial Presentation */}
      <AppShowcase
        ref={showcaseRef}
        onOpenAuth={(mode) => setActiveAuthMode(mode)}
      />

      {/* Dual Split-Screen Side-Docked Luxury Auth Panels */}
      <AuthPanels
        activeAuthMode={activeAuthMode}
        onClose={() => setActiveAuthMode(null)}
        onSwitch={(mode) => setActiveAuthMode(mode)}
      />

      {/* Minimal HUD Interaction Hint */}
      <HudHint ref={hudHintRef} />

      {/* Minimal Scroll Progress Bar */}
      <ProgressBar ref={progressBarRef} />
    </main>
  );
}
