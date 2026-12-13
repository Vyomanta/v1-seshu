'use client';

import React from 'react';
import { ShopkeeperTabType } from '@/types/shopkeeper-dashboard';

interface ShopkeeperHeroBannerProps {
  onNavigateTab: (tab: ShopkeeperTabType) => void;
  onOpenSubmitListing?: () => void;
}

export default function ShopkeeperHeroBanner({
  onNavigateTab,
  onOpenSubmitListing,
}: ShopkeeperHeroBannerProps) {
  return (
    <section className="lumiere-hero-banner-pristine" aria-label="Shopkeeper Vault Showcase">
      <div className="lumiere-shopkeeper-hero-wrap">
        <div className="lumiere-hero-left-col">
          <div className="lumiere-hero-subhead-row">
            <span className="lumiere-hero-subhead">SHOPKEEPER VAULT</span>
            <span className="lumiere-hero-line-accent" />
          </div>

          <h1 className="lumiere-hero-title">
            Manage Inventory, Orders<br />and Client Relationships
          </h1>

          <p className="lumiere-hero-desc">
            Source wholesale lots from verified bourse traders, submit curated solitaires for Admin approval, and serve your salon clients — strictly isolated to your boutique.
          </p>

          <div className="lumiere-hero-btn-row" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => onNavigateTab('trader-inventory')}
              className="lumiere-hero-btn"
              title="Browse Trader Inventory and Tier-1 Wholesale Exchange"
            >
              <span>Trader Inventory &amp; Sourcing</span>
              <span className="lumiere-hero-arrow">➔</span>
            </button>

            <button
              type="button"
              onClick={() => (onOpenSubmitListing ? onOpenSubmitListing() : onNavigateTab('inventory'))}
              className="lumiere-btn-hero-outline"
              title="Submit a new solitaire for Admin curation"
            >
              <span>+ Submit Solitaire to Retail</span>
              <span className="lumiere-hero-arrow">➔</span>
            </button>
          </div>
        </div>

        <div className="lumiere-shopkeeper-sketch-col">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/shopkeeper_assets/01_hero_jeweller_diamond_sketch.png"
            alt="Jeweler loupe, tweezers and brilliant cut diamond drafting sketch"
            className="lumiere-shopkeeper-sketch-img"
          />
        </div>

        <div className="lumiere-shopkeeper-pillar">
          <div className="lumiere-pillar-diamond-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#C5A880" strokeWidth="1.8">
              <path d="M6 3h12l4 6-10 12L2 9z" />
              <path d="M2 9h20M10 3l-2 6 4 12 4-12-2-6" />
            </svg>
          </div>
          <span className="lumiere-pillar-word">SOURCE</span>
          <span className="lumiere-pillar-word">SELL</span>
          <span className="lumiere-pillar-word">BUYBACK</span>
          <span className="lumiere-pillar-word">EARN</span>
        </div>
      </div>
    </section>
  );
}
