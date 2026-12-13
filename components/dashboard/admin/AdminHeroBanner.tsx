'use client';

import React from 'react';
import { AdminTabType } from '@/types/admin-dashboard';

interface AdminHeroBannerProps {
  onNavigateTab: (tab: AdminTabType) => void;
  onInitiateAudit?: () => void;
  onOpenOnboardPartner?: () => void;
}

export default function AdminHeroBanner({
  onNavigateTab,
  onInitiateAudit,
  onOpenOnboardPartner,
}: AdminHeroBannerProps) {
  return (
    <section className="lumiere-hero-banner-pristine" aria-label="Master Vault Governance">
      <div className="lumiere-shopkeeper-hero-wrap">
        {/* Left Column: Heading, Subtitle & Action CTAs */}
        <div className="lumiere-hero-left-col">
          <div className="lumiere-hero-subhead-row">
            <span className="lumiere-hero-subhead">MASTER VAULT</span>
            <span className="lumiere-hero-line-accent" />
          </div>

          <h1 className="lumiere-hero-title">
            Master Vault Control Console
          </h1>

          <p className="lumiere-hero-desc">
            Approve GIA-certified retail listings, confirm physical vault handovers, onboard verified boutiques and trading houses, and review escalated disputes.
          </p>

          <div className="lumiere-hero-btn-row" style={{ gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="lumiere-hero-btn"
              onClick={() => onNavigateTab('curation')}
              title="Review pending retail marketplace submissions"
            >
              <span>Curation Queue</span>
              <span className="lumiere-hero-arrow">➔</span>
            </button>

            <button
              type="button"
              className="lumiere-btn-hero-gold"
              onClick={() => (onInitiateAudit ? onInitiateAudit() : onNavigateTab('audits'))}
              title="Record or review Big 4 physical vault audits"
            >
              <span>Vault Audits</span>
              <span className="lumiere-hero-arrow">➔</span>
            </button>

            <button
              type="button"
              className="lumiere-btn-hero-outline"
              onClick={() => (onOpenOnboardPartner ? onOpenOnboardPartner() : onNavigateTab('boutiques'))}
              title="Onboard a new Boutique or Trading House"
            >
              <span>+ Onboard Partner</span>
              <span className="lumiere-hero-arrow">➔</span>
            </button>
          </div>
        </div>

        {/* Center Column: Master Vault Console Etched Sketch Artwork */}
        <div className="lumiere-shopkeeper-sketch-col">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/admin_assets/01_hero_master_vault_admin_sketch.png"
            alt="Master Vault Control Console Security Director Sketch"
            className="lumiere-shopkeeper-sketch-img"
            loading="eager"
          />
        </div>

        {/* Right Column: Architectural Haute Joaillerie Vertical Pillars */}
        <div className="lumiere-shopkeeper-pillar" aria-hidden="true">
          <div className="lumiere-pillar-diamond-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#C5A880" strokeWidth="1.8">
              <path d="M6 3h12l4 6-10 12L2 9z" />
              <path d="M2 9h20M10 3l-2 6 4 12 4-12-2-6" />
            </svg>
          </div>
          <span className="lumiere-pillar-word">SECURITY</span>
          <span className="lumiere-pillar-word">AUDIT</span>
          <span className="lumiere-pillar-word">CUSTODY</span>
          <span className="lumiere-pillar-word">CONTROL</span>
        </div>
      </div>
    </section>
  );
}
