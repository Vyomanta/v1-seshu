'use client';

import React from 'react';
import { AdminTabType } from '@/types/admin-dashboard';

interface AdminMetricCardsProps {
  onSelectTab: (tab: AdminTabType) => void;
  pendingCount?: number;
  approvedCount?: number;
  totalAuditedReserves?: string;
  totalPlatformVolume?: string;
  platformCommissionRevenue?: string;
  escrowPoolLocked?: string;
}

export default function AdminMetricCards({
  onSelectTab,
  pendingCount = 0,
  approvedCount = 0,
  totalAuditedReserves = '$0.00',
  totalPlatformVolume = '$0.00',
  platformCommissionRevenue = '$0.00',
  escrowPoolLocked = '$0.00',
}: AdminMetricCardsProps) {
  return (
    <section className="lumiere-metrics-grid" aria-label="Key Vault Metrics">
      {/* Card 1: Approvals Queue */}
      <div
        className="lumiere-metric-card cursor-pointer"
        onClick={() => onSelectTab('curation')}
        title="Review Pending Submissions"
      >
        <div className="lumiere-metric-header">
          <div className="lumiere-metric-title-group">
            <span className="lumiere-metric-icon-circle">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </span>
            <span className="lumiere-metric-label">Approvals Queue</span>
          </div>

          <div className="lumiere-metric-badge-dropdown">
            <span>Live Queue</span>
          </div>
        </div>

        <div className="lumiere-metric-body relative">
          <div className="lumiere-metric-number-col">
            <span className="lumiere-metric-value">{pendingCount} Pending</span>
            <span className="lumiere-metric-sub green">
              {pendingCount > 0 ? '▲ Action: Verify Inscriptions' : '✓ All Submissions Cleared'}
            </span>
          </div>

          <div className="lumiere-metric-art-box">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/admin_assets/02_vault_inflow_chart_sketch.png"
              alt="Approvals queue growth chart sketch"
              className="lumiere-metric-sketch-img"
            />
          </div>
        </div>
      </div>

      {/* Card 2: Audited Vault Reserves */}
      <div
        className="lumiere-metric-card cursor-pointer"
        onClick={() => onSelectTab('audits')}
        title="Inspect Physical Vault Reserves"
      >
        <div className="lumiere-metric-header">
          <div className="lumiere-metric-title-group">
            <span className="lumiere-metric-icon-circle">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
            </span>
            <span className="lumiere-metric-label">Audited Vault Reserves</span>
          </div>
        </div>

        <div className="lumiere-metric-body relative">
          <div className="lumiere-metric-number-col">
            <span className="lumiere-metric-value">{totalAuditedReserves}</span>
            <span className="lumiere-metric-sub green">Platform GMV: {totalPlatformVolume}</span>
          </div>

          <div className="lumiere-metric-art-box">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/admin_assets/03_pending_orders_clipboard_sketch.png"
              alt="Vault reserves clipboard sketch"
              className="lumiere-metric-sketch-img"
            />
          </div>
        </div>
      </div>

      {/* Card 3: Live Marketplace Solitaires */}
      <div
        className="lumiere-metric-card cursor-pointer"
        onClick={() => onSelectTab('inventory')}
        title="View Approved Retail Marketplace Solitaires"
      >
        <div className="lumiere-metric-header">
          <div className="lumiere-metric-title-group">
            <span className="lumiere-metric-icon-circle">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6 3h12l4 6-10 12L2 9z" />
                <path d="M2 9h20M10 3l-2 6 4 12 4-12-2-6" />
              </svg>
            </span>
            <span className="lumiere-metric-label">Approved Solitaires</span>
          </div>
        </div>

        <div className="lumiere-metric-body relative">
          <div className="lumiere-metric-number-col">
            <span className="lumiere-metric-value">{approvedCount} Live</span>
            <span className="lumiere-metric-sub">Verified for Retail Marketplace</span>
          </div>

          <div className="lumiere-metric-art-box">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/admin_assets/04_active_listings_ring_sketch.png"
              alt="Solitaire ring sketch"
              className="lumiere-metric-sketch-img"
            />
          </div>
        </div>
      </div>

      {/* Card 4: Platform Clearing Fees & Escrow Pool */}
      <div
        className="lumiere-metric-card cursor-pointer"
        onClick={() => onSelectTab('commissions')}
        title="Inspect Escrow Pool & Clearing Commissions"
      >
        <div className="lumiere-metric-header">
          <div className="lumiere-metric-title-group">
            <span className="lumiere-metric-icon-circle">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="8" r="7" />
                <polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88" />
              </svg>
            </span>
            <span className="lumiere-metric-label">Clearing Revenue</span>
          </div>
        </div>

        <div className="lumiere-metric-body relative">
          <div className="lumiere-metric-number-col">
            <span className="lumiere-metric-value">{platformCommissionRevenue}</span>
            <span className="lumiere-metric-sub green">Escrow locked: {escrowPoolLocked}</span>
          </div>

          <div className="lumiere-metric-art-box">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/admin_assets/05_commission_coin_stack_sketch.png"
              alt="Commission coin stack sketch"
              className="lumiere-metric-sketch-img"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
