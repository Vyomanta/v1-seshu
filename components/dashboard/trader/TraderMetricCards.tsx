'use client';

import React from 'react';
import { TraderTabType } from '@/types/trader-dashboard';

interface TraderMetricCardsProps {
  onSelectTab: (tab: TraderTabType) => void;
  totalSales?: string;
  pendingOrdersCount?: number;
  activeListingsCount?: number;
  pendingBidsCount?: number;
  escrowAvailable?: string;
  escrowLocked?: string;
}

export default function TraderMetricCards({
  onSelectTab,
  totalSales = '$0.00',
  pendingOrdersCount = 0,
  activeListingsCount = 0,
  pendingBidsCount = 0,
  escrowAvailable = '$0.00',
  escrowLocked = '$0.00',
}: TraderMetricCardsProps) {
  return (
    <section className="lumiere-metrics-grid" aria-label="Key Trader Bourse Metrics">
      {/* Card 1: Total Wholesale Sales */}
      <div
        className="lumiere-metric-card cursor-pointer"
        onClick={() => onSelectTab('orders')}
        title="View B2B Wholesale Sales Ledger"
      >
        <div className="lumiere-metric-header">
          <div className="lumiere-metric-title-group">
            <span className="lumiere-metric-icon-circle">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 6v12M15 9.5c0-1.5-1.5-2-3-2s-3 .5-3 2 1.5 2 3 2.5 3 1 3 2.5-1.5 2-3 2-3-.5-3-2" />
              </svg>
            </span>
            <span className="lumiere-metric-label">Wholesale Sales</span>
          </div>

          <div className="lumiere-metric-badge-dropdown">
            <span>Live B2B</span>
          </div>
        </div>

        <div className="lumiere-metric-body relative">
          <div className="lumiere-metric-number-col">
            <span className="lumiere-metric-value">{totalSales}</span>
            <span className="lumiere-metric-sub green">Cleared across boutique partners</span>
          </div>

          <div className="lumiere-metric-art-box">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/trader_assets/02_sales_growth_chart_sketch.png"
              alt="Sales growth chart sketch"
              className="lumiere-metric-sketch-img"
            />
          </div>
        </div>
      </div>

      {/* Card 2: Pending B2B Orders */}
      <div
        className="lumiere-metric-card cursor-pointer"
        onClick={() => onSelectTab('orders')}
        title="Review Pending Wholesale Orders"
      >
        <div className="lumiere-metric-header">
          <div className="lumiere-metric-title-group">
            <span className="lumiere-metric-icon-circle">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
                <rect x="9" y="3" width="6" height="4" rx="1" />
                <path d="M9 14l2 2 4-4" />
              </svg>
            </span>
            <span className="lumiere-metric-label">Pending Orders</span>
          </div>
        </div>

        <div className="lumiere-metric-body relative">
          <div className="lumiere-metric-number-col">
            <span className="lumiere-metric-value">{pendingOrdersCount}</span>
            <span className="lumiere-metric-sub">
              {pendingBidsCount > 0
                ? `${pendingBidsCount} pending boutique bids`
                : 'Awaiting dispatch or receipt'}
            </span>
          </div>

          <div className="lumiere-metric-art-box">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/trader_assets/03_pending_orders_clipboard_sketch.png"
              alt="Pending orders clipboard sketch"
              className="lumiere-metric-sketch-img"
            />
          </div>
        </div>
      </div>

      {/* Card 3: Active B2B Lots */}
      <div
        className="lumiere-metric-card cursor-pointer"
        onClick={() => onSelectTab('inventory')}
        title="View Active Wholesale Lots"
      >
        <div className="lumiere-metric-header">
          <div className="lumiere-metric-title-group">
            <span className="lumiere-metric-icon-circle">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6 3h12l4 6-10 12L2 9z" />
                <path d="M2 9h20M10 3l-2 6 4 12 4-12-2-6" />
              </svg>
            </span>
            <span className="lumiere-metric-label">Published B2B Lots</span>
          </div>
        </div>

        <div className="lumiere-metric-body relative">
          <div className="lumiere-metric-number-col">
            <span className="lumiere-metric-value">{activeListingsCount}</span>
            <span className="lumiere-metric-sub">Visible to verified shopkeepers</span>
          </div>

          <div className="lumiere-metric-art-box">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/trader_assets/04_active_listings_ring_sketch.png"
              alt="Diamond ring sketch"
              className="lumiere-metric-sketch-img"
            />
          </div>
        </div>
      </div>

      {/* Card 4: Escrow Settlement Balance */}
      <div
        className="lumiere-metric-card cursor-pointer"
        onClick={() => onSelectTab('escrow')}
        title="View Settlement & Escrow Balances"
      >
        <div className="lumiere-metric-header">
          <div className="lumiere-metric-title-group">
            <span className="lumiere-metric-icon-circle">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="8" r="7" />
                <polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88" />
              </svg>
            </span>
            <span className="lumiere-metric-label">Settlement Balance</span>
          </div>
        </div>

        <div className="lumiere-metric-body relative">
          <div className="lumiere-metric-number-col">
            <span className="lumiere-metric-value">{escrowAvailable}</span>
            <span className="lumiere-metric-sub green">Locked in escrow: {escrowLocked}</span>
          </div>

          <div className="lumiere-metric-art-box">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/trader_assets/05_commission_coin_stack_sketch.png"
              alt="Commission coin stack sketch"
              className="lumiere-metric-sketch-img"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
