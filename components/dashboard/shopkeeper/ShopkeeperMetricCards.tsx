'use client';

import React from 'react';
import { ShopkeeperTabType } from '@/types/shopkeeper-dashboard';

interface ShopkeeperMetricCardsProps {
  onSelectTab: (tab: ShopkeeperTabType) => void;
  totalSales?: string;
  netSettlement?: string;
  pendingOrdersCount?: number;
  activeListingsCount?: number;
  pendingApprovalsCount?: number;
  liquidityAvailable?: string;
}

export default function ShopkeeperMetricCards({
  onSelectTab,
  totalSales = '$0.00',
  netSettlement = '$0.00',
  pendingOrdersCount = 0,
  activeListingsCount = 0,
  pendingApprovalsCount = 0,
  liquidityAvailable = '$0.00',
}: ShopkeeperMetricCardsProps) {
  return (
    <section className="lumiere-metrics-grid" aria-label="Key Shopkeeper Metrics">
      {/* Card 1: Total Sales */}
      <div
        className="lumiere-metric-card cursor-pointer"
        onClick={() => onSelectTab('orders')}
        title="View Total Sales Ledger"
      >
        <div className="lumiere-metric-header">
          <div className="lumiere-metric-title-group">
            <span className="lumiere-metric-icon-circle">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 6v12M15 9.5c0-1.5-1.5-2-3-2s-3 .5-3 2 1.5 2 3 2.5 3 1 3 2.5-1.5 2-3 2-3-.5-3-2" />
              </svg>
            </span>
            <span className="lumiere-metric-label">Total Sales</span>
          </div>

          <div className="lumiere-metric-badge-dropdown">
            <span>Live Ledger</span>
          </div>
        </div>

        <div className="lumiere-metric-body relative">
          <div className="lumiere-metric-number-col">
            <span className="lumiere-metric-value">{totalSales}</span>
            <span className="lumiere-metric-sub green">Net settlement: {netSettlement}</span>
          </div>

          <div className="lumiere-metric-art-box">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/shopkeeper_assets/02_sales_growth_chart_sketch.png"
              alt="Sales growth chart sketch"
              className="lumiere-metric-sketch-img"
            />
          </div>
        </div>
      </div>

      {/* Card 2: Pending Orders */}
      <div
        className="lumiere-metric-card cursor-pointer"
        onClick={() => onSelectTab('orders')}
        title="Review Pending Client Orders"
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
              {pendingOrdersCount > 0 ? 'Requires dispatch tracking' : 'All orders fulfilled'}
            </span>
          </div>

          <div className="lumiere-metric-art-box">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/shopkeeper_assets/03_pending_orders_clipboard_sketch.png"
              alt="Pending orders clipboard sketch"
              className="lumiere-metric-sketch-img"
            />
          </div>
        </div>
      </div>

      {/* Card 3: Active Listings */}
      <div
        className="lumiere-metric-card cursor-pointer"
        onClick={() => onSelectTab('inventory')}
        title="View Active Showroom Inventory"
      >
        <div className="lumiere-metric-header">
          <div className="lumiere-metric-title-group">
            <span className="lumiere-metric-icon-circle">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6 3h12l4 6-10 12L2 9z" />
                <path d="M2 9h20M10 3l-2 6 4 12 4-12-2-6" />
              </svg>
            </span>
            <span className="lumiere-metric-label">Active Listings</span>
          </div>
        </div>

        <div className="lumiere-metric-body relative">
          <div className="lumiere-metric-number-col">
            <span className="lumiere-metric-value">{activeListingsCount}</span>
            <span className="lumiere-metric-sub">
              {pendingApprovalsCount > 0
                ? `${pendingApprovalsCount} awaiting Admin approval`
                : 'Live on Retail Marketplace'}
            </span>
          </div>

          <div className="lumiere-metric-art-box">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/shopkeeper_assets/04_active_listings_ring_sketch.png"
              alt="Diamond ring sketch"
              className="lumiere-metric-sketch-img"
            />
          </div>
        </div>
      </div>

      {/* Card 4: Available Liquidity */}
      <div
        className="lumiere-metric-card cursor-pointer"
        onClick={() => onSelectTab('commissions')}
        title="View Salon Escrow & Settlements"
      >
        <div className="lumiere-metric-header">
          <div className="lumiere-metric-title-group">
            <span className="lumiere-metric-icon-circle">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="8" r="6" />
                <path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11" />
              </svg>
            </span>
            <span className="lumiere-metric-label">Escrow Liquidity</span>
          </div>
        </div>

        <div className="lumiere-metric-body relative">
          <div className="lumiere-metric-number-col">
            <span className="lumiere-metric-value">{liquidityAvailable}</span>
            <span className="lumiere-metric-sub green">Available for buybacks &amp; B2B</span>
          </div>

          <div className="lumiere-metric-art-box">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/shopkeeper_assets/05_commission_coin_stack_sketch.png"
              alt="Commission coin stack sketch"
              className="lumiere-metric-sketch-img"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

