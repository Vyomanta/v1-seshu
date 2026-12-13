'use client';

import React, { forwardRef } from 'react';

interface BrandHeroProps {
  style?: React.CSSProperties;
}

const BrandHero = forwardRef<HTMLDivElement, BrandHeroProps>(function BrandHero(
  { style },
  ref
) {
  return (
    <div id="brand-hero" ref={ref} style={style}>
      <div className="brand-emblem">✦</div>
      <div className="brand-eyebrow">MAISON DE HAUTE JOAILLERIE • PARIS</div>
      <h1 className="brand-title">LUMIÈRE</h1>
      <div className="brand-tagline">BRILLIANCE IN PERFECTION</div>
    </div>
  );
});

export default BrandHero;

