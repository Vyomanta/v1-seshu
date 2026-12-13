'use client';

import React, { forwardRef } from 'react';
import SpecGrid from './SpecGrid';
import ActionButtons from './ActionButtons';

interface AppShowcaseProps {
  onOpenAuth: (mode: 'signup' | 'login') => void;
  style?: React.CSSProperties;
}

const AppShowcase = forwardRef<HTMLDivElement, AppShowcaseProps>(function AppShowcase(
  { onOpenAuth, style },
  ref
) {
  return (
    <div id="app-showcase" ref={ref} style={style}>
      <div className="app-editorial">
        <div className="app-eyebrow">
          <span className="app-emblem">✦</span>
          <span className="app-eyebrow-text">LUMIÈRE PLATFORM • DIGITAL ATELIER</span>
          <span className="app-emblem">✦</span>
        </div>

        <h2 className="app-heading">
          <span className="app-heading-line">THE ARCHITECTURE OF</span>
          <span className="app-heading-accent">FLAWLESS RARITY</span>
        </h2>

        <div className="app-divider-line"></div>

        <p className="app-description">
          Experience institutional-grade diamond provenance. Inspect facet-level mathematical brilliance with real-time 3D raytracing, trade vault-backed certified stones, and custody physical solitaires with cryptographic assurance.
        </p>

        {/* Luxury Architectural Spec Grid */}
        <SpecGrid />

        {/* Action Buttons */}
        <ActionButtons onOpenAuth={onOpenAuth} />

        <div className="app-footnote">
          <span>AVAILABLE ON IOS • ANDROID • DESKTOP WEB</span>
        </div>
      </div>
    </div>
  );
});

export default AppShowcase;

