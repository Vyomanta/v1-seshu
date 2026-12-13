'use client';

import React from 'react';
import { TraderTabType } from '@/types/trader-dashboard';

interface TraderHeroBannerProps {
  onNavigateTab: (tab: TraderTabType) => void;
  onOpenListParcel?: () => void;
}

export default function TraderHeroBanner({ onNavigateTab, onOpenListParcel }: TraderHeroBannerProps) {
  return (
    <section className="lumiere-hero-banner-pristine" aria-label="Trader Bourse Showcase">
      <div className="lumiere-trader-hero-wrap">
        <div className="lumiere-hero-left-col">
          <div className="lumiere-hero-subhead-row">
            <span className="lumiere-hero-subhead">TRADER BOURSE</span>
            <span className="lumiere-hero-line-accent" />
          </div>

          <h1 className="lumiere-hero-title">
            Wholesale Bourse Trading<br />and Direct Order Settlement
          </h1>

          <p className="lumiere-hero-desc">
            Publish certified diamond parcels to verified shopkeeper boutiques, negotiate OTC trade requests, manage memo lines, and settle wholesale contracts strictly inside the Tier-1 B2B exchange.
          </p>

          <div className="lumiere-hero-btn-row" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => (onOpenListParcel ? onOpenListParcel() : onNavigateTab('inventory'))}
              className="lumiere-hero-btn"
              title="Publish a new wholesale diamond lot to the Tier-1 B2B Exchange"
            >
              <span>+ List Wholesale Parcel</span>
              <span className="lumiere-hero-arrow">➔</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('bids')}
              className="lumiere-btn-hero-outline"
              title="Review incoming B2B boutique bids and counteroffers"
            >
              <span>Review B2B Bids</span>
              <span className="lumiere-hero-arrow">➔</span>
            </button>
          </div>
        </div>

        {/* Center & Right Sketch Illustration (Dealers, Gemologists, Desk Lamp & Neoclassical Bourse Hall) */}
        <div className="lumiere-trader-sketch-col">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/trader_assets/01_hero_bourse_dealers_sketch.png"
            alt="Diamond merchant inspecting brilliant stone under desk lamp with colleagues in European bourse hall"
            className="lumiere-trader-sketch-img"
          />
        </div>
      </div>
    </section>
  );
}
