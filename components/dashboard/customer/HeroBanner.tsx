'use client';

import React from 'react';

interface HeroBannerProps {
  onOpenMarketplace?: () => void;
}

export default function HeroBanner({ onOpenMarketplace }: HeroBannerProps) {
  return (
    <section className="lumiere-hero-banner-pristine" aria-label="Diamond Vault Showcase">
      <div className="lumiere-hero-pristine-wrapper">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/dashboard_assets/01_hero_diamond_artwork_notext.png"
          alt="Lumière Diamond Vault"
          className="lumiere-hero-pristine-img"
        />

        <div className="lumiere-hero-content-overlay">
          <div className="lumiere-hero-subhead-row">
            <span className="lumiere-hero-subhead">YOUR DIAMOND VAULT</span>
            <span className="lumiere-hero-line-accent" />
          </div>

          <h1 className="lumiere-hero-title">
            Timeless Diamonds<br />for a Brighter Future
          </h1>

          <p className="lumiere-hero-desc">
            Curated solitaires from verified haute joaillerie maisons and anonymized private collectors — secured in Swiss bonded vault custody.
          </p>

          <div className="lumiere-hero-btn-row">
            <button
              type="button"
              onClick={onOpenMarketplace}
              className="lumiere-hero-btn"
              title="Browse Admin-Approved Retail Marketplace"
            >
              <span>Explore Retail Marketplace</span>
              <span className="lumiere-hero-arrow">➔</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
