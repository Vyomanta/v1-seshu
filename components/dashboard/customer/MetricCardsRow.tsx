'use client';

import React from 'react';
import { CustomerTabType } from '@/types/customer-dashboard';

interface MetricCardsRowProps {
  onSelectTab: (tab: CustomerTabType) => void;
  totalEarnings?: string;
  vaultStonesCount?: number;
  portfolioValuation?: string;
  inTransitCount?: number;
  cashVaultAvailable?: string;
  cashVaultLocked?: string;
}

export default function MetricCardsRow({
  onSelectTab,
  totalEarnings = '$0.00',
  vaultStonesCount = 0,
  portfolioValuation = '$0',
  inTransitCount = 0,
  cashVaultAvailable = '$0',
  cashVaultLocked = '$0',
}: MetricCardsRowProps) {
  return (
    <section className="lumiere-metrics-grid" aria-label="Key Vault Metrics">
      {/* Card 1: Total Earnings */}
      <div
        className="lumiere-metric-card cursor-pointer"
        onClick={() => onSelectTab('earnings')}
        title="View Total Earnings Ledger"
      >
        <div className="lumiere-metric-header">
          <div className="lumiere-metric-title-group">
            <span className="lumiere-metric-icon-circle">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 6v12M15 9.5c0-1.5-1.5-2-3-2s-3 .5-3 2 1.5 2 3 2.5 3 1 3 2.5-1.5 2-3 2-3-.5-3-2" />
              </svg>
            </span>
            <span className="lumiere-metric-label">Total Earnings</span>
          </div>

          <div className="lumiere-metric-badge-dropdown">
            <span>Live Ledger</span>
          </div>
        </div>

        <div className="lumiere-metric-body">
          <div className="lumiere-metric-number-col">
            <span className="lumiere-metric-value">{totalEarnings}</span>
            <span className="lumiere-metric-sub green">Verified Swiss Vault Yields</span>
          </div>

          <div className="lumiere-metric-sparkline-wrap">
            <svg viewBox="0 0 100 40" className="lumiere-sparkline-svg" preserveAspectRatio="none">
              <defs>
                <linearGradient id="sparklineGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2E6B52" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#2E6B52" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <path
                d="M0,32 C20,32 30,28 45,26 C60,24 70,18 85,12 C92,9 96,6 100,6 L100,40 L0,40 Z"
                fill="url(#sparklineGrad)"
              />
              <path
                d="M0,32 C20,32 30,28 45,26 C60,24 70,18 85,12 C92,9 96,6 100,6"
                fill="none"
                stroke="#1B4D3E"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <circle cx="100" cy="6" r="3" fill="#1B4D3E" />
            </svg>
          </div>
        </div>
      </div>

      {/* Card 2: Vault Portfolio */}
      <div
        className="lumiere-metric-card cursor-pointer"
        onClick={() => onSelectTab('portfolio')}
        title="View Vault Portfolio Solitaires"
      >
        <div className="lumiere-metric-header">
          <div className="lumiere-metric-title-group">
            <span className="lumiere-metric-icon-circle">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6 3h12l4 6-10 12L2 9z" />
                <path d="M2 9h20M10 3l-2 6 4 12 4-12-2-6" />
              </svg>
            </span>
            <span className="lumiere-metric-label">Vault Portfolio</span>
          </div>
        </div>

        <div className="lumiere-metric-body relative">
          <div className="lumiere-metric-number-col">
            <span className="lumiere-metric-value">{vaultStonesCount} Stones</span>
            <span className="lumiere-metric-sub">Valuation: {portfolioValuation}</span>
          </div>

          <div className="lumiere-metric-diamond-art">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/dashboard_assets/02_line_art_diamond.png"
              alt="Line art diamond"
              className="lumiere-line-art-img"
            />
          </div>
        </div>
      </div>

      {/* Card 3: In-Transit Orders */}
      <div
        className="lumiere-metric-card cursor-pointer"
        onClick={() => onSelectTab('orders')}
        title="Track Active Armored Transit Orders"
      >
        <div className="lumiere-metric-header">
          <div className="lumiere-metric-title-group">
            <span className="lumiere-metric-icon-circle">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <polyline points="9 12 11 14 15 10" />
              </svg>
            </span>
            <span className="lumiere-metric-label">Orders In Transit</span>
          </div>
        </div>

        <div className="lumiere-metric-body relative">
          <div className="lumiere-metric-number-col">
            <span className="lumiere-metric-value">{inTransitCount}</span>
            <span className="lumiere-metric-sub">
              {inTransitCount > 0 ? 'Armored transit active' : 'All orders in custody'}
            </span>
          </div>

          <div className="lumiere-metric-orders-art">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/dashboard_assets/pending_orders_3d.png"
              alt="Pending Orders illustration"
              className="lumiere-orders-3d-img"
            />
          </div>
        </div>
      </div>

      {/* Card 4: Swiss Cash Vault */}
      <div
        className="lumiere-metric-card cursor-pointer"
        onClick={() => onSelectTab('marketplace')}
        title="Available Swiss Cash Vault Escrow Balance"
      >
        <div className="lumiere-metric-header">
          <div className="lumiere-metric-title-group">
            <span className="lumiere-metric-icon-circle">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="8" r="7" />
                <polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88" />
              </svg>
            </span>
            <span className="lumiere-metric-label">Swiss Cash Vault</span>
          </div>

          <span className="lumiere-metric-clock-icon" title="Escrow Locked">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#7A847E" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
          </span>
        </div>

        <div className="lumiere-metric-body">
          <div className="lumiere-metric-number-col">
            <span className="lumiere-metric-value">{cashVaultAvailable}</span>
            <span className="lumiere-metric-sub">Locked in Escrow: {cashVaultLocked}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
