'use client';

import React from 'react';
import { TraderTabType } from '@/types/trader-dashboard';

export interface TraderOverviewOrderRow {
  id: string;
  orderNumber: string;
  counterpartyName: string;
  details: string;
  amount: string;
  status: string;
}

export interface TraderMonthlyBarPoint {
  month: string;
  amount: number;
  formatted: string;
  heightPct: number;
  isCurrent: boolean;
}

interface TraderOverviewTabProps {
  onSelectTab: (tab: TraderTabType) => void;
  monthlySales?: TraderMonthlyBarPoint[];
  orders?: TraderOverviewOrderRow[];
  inventoryBreakdown?: Array<{ category: string; count: number }>;
}

function formatAxisTick(value: number): string {
  if (value <= 0) return '0';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}K`;
  return `${Math.round(value)}`;
}

/**
 * Wall 1 Clean Component: Renders ONLY Tier-1 B2B Wholesale Orders with Boutique counterparties.
 * Zero retail Customer identities ever appear in the Trader workspace.
 */
export default function TraderOverviewTab({
  onSelectTab,
  monthlySales = [],
  orders = [],
  inventoryBreakdown = [],
}: TraderOverviewTabProps) {
  const maxVal = Math.max(10000, ...monthlySales.map((m) => m.amount));
  const yTicks = [1, 0.8, 0.6, 0.4, 0.2, 0].map((r) => formatAxisTick(maxVal * r));

  const totalItems = inventoryBreakdown.reduce((acc, i) => acc + i.count, 0);
  const colors = ['#102A20', '#4E7A68', '#7A8E85', '#C5A880', '#9E8047'];
  const circumference = 2 * Math.PI * 46;
  let cumulativeOffset = 0;
  const donutSegments = inventoryBreakdown.map((seg, idx) => {
    const pct = totalItems > 0 ? seg.count / totalItems : 0;
    const length = pct * circumference;
    const offset = -cumulativeOffset;
    cumulativeOffset += length;
    return {
      ...seg,
      color: colors[idx % colors.length],
      length,
      offset,
      pctRounded: Math.round(pct * 100),
    };
  });

  return (
    <div className="lumiere-overview-grid" aria-label="Trader B2B Overview Grid">
      {/* 1. B2B Wholesale Clearing Volume */}
      <section className="lumiere-card lumiere-chart-card">
        <div className="lumiere-card-header">
          <div className="lumiere-card-title-group">
            <span className="lumiere-card-icon">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="20" x2="18" y2="10" />
                <line x1="12" y1="20" x2="12" y2="4" />
                <line x1="6" y1="20" x2="6" y2="14" />
              </svg>
            </span>
            <h3 className="lumiere-card-title">Wholesale Clearing Volume</h3>
          </div>

          <div
            className="lumiere-dropdown-pill cursor-pointer"
            onClick={() => onSelectTab('orders')}
            title="View Wholesale Orders"
          >
            <span>Last 6 Months</span>
          </div>
        </div>

        <div className="lumiere-barchart-container">
          <div className="lumiere-y-axis">
            {yTicks.map((tick, idx) => (
              <span key={`${tick}-${idx}`}>{tick}</span>
            ))}
          </div>

          <div className="lumiere-bars-track">
            <div className="lumiere-grid-line" style={{ bottom: '100%' }} />
            <div className="lumiere-grid-line" style={{ bottom: '75%' }} />
            <div className="lumiere-grid-line" style={{ bottom: '50%' }} />
            <div className="lumiere-grid-line" style={{ bottom: '25%' }} />
            <div className="lumiere-grid-line" style={{ bottom: '0%' }} />

            <div className="lumiere-bars-row">
              {monthlySales.map((item) => (
                <div key={item.month} className="lumiere-bar-col">
                  <div className="lumiere-bar-wrapper">
                    <div
                      className={`lumiere-bar-fill ${item.isCurrent ? 'active' : ''}`}
                      style={{ height: `${Math.max(item.amount > 0 ? 10 : 3, item.heightPct)}%` }}
                      title={`${item.month}: ${item.formatted}`}
                    />
                  </div>
                  <span className="lumiere-bar-label">{item.month}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Live Wholesale Inventory Composition */}
      <section className="lumiere-card lumiere-donut-card">
        <div className="lumiere-card-header">
          <div className="lumiere-card-title-group">
            <span className="lumiere-card-icon">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="14" width="7" height="7" rx="1.5" />
                <rect x="3" y="14" width="7" height="7" rx="1.5" />
              </svg>
            </span>
            <h3 className="lumiere-card-title">Bourse Stock Summary</h3>
          </div>
        </div>

        <div className="lumiere-donut-body">
          <div className="lumiere-donut-chart-wrap">
            <svg viewBox="0 0 120 120" className="lumiere-donut-svg">
              {totalItems === 0 ? (
                <circle cx="60" cy="60" r="46" fill="transparent" stroke="#E5E0D5" strokeWidth="16" />
              ) : (
                donutSegments.map((seg) => (
                  <circle
                    key={seg.category}
                    cx="60"
                    cy="60"
                    r="46"
                    fill="transparent"
                    stroke={seg.color}
                    strokeWidth="16"
                    strokeDasharray={`${seg.length.toFixed(1)} ${circumference.toFixed(1)}`}
                    strokeDashoffset={seg.offset.toFixed(1)}
                    transform="rotate(-90 60 60)"
                  />
                ))
              )}
            </svg>
            <div className="lumiere-donut-center">
              <span className="lumiere-donut-val">{totalItems}</span>
              <span className="lumiere-donut-lbl">Active Lots</span>
            </div>
          </div>

          <div className="lumiere-donut-legend">
            {donutSegments.length === 0 ? (
              <span className="text-xs text-neutral-500">No active wholesale lots in vault</span>
            ) : (
              donutSegments.map((seg) => (
                <div key={seg.category} className="lumiere-legend-row">
                  <div className="lumiere-legend-left">
                    <span className="lumiere-legend-dot" style={{ background: seg.color }} />
                    <span className="lumiere-legend-text">{seg.category}</span>
                  </div>
                  <span className="lumiere-legend-pct">
                    {seg.count} ({seg.pctRounded}%)
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* 3. Recent B2B Wholesale Orders (Boutique Counterparties ONLY) */}
      <section className="lumiere-card lumiere-orders-card">
        <div className="lumiere-card-header">
          <div className="lumiere-card-title-group">
            <span className="lumiere-card-icon">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
            </span>
            <h3 className="lumiere-card-title">Recent B2B Boutique Orders</h3>
          </div>

          <button type="button" onClick={() => onSelectTab('orders')} className="lumiere-link-btn">
            <span>View All</span>
            <span className="ml-1">➔</span>
          </button>
        </div>

        <div className="lumiere-table-container">
          <table className="lumiere-table">
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Boutique Counterparty</th>
                <th>Lot Specification</th>
                <th>Amount</th>
                <th className="text-right">Status</th>
              </tr>
            </thead>
            <tbody>
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', color: '#6B7280', padding: '20px' }}>
                    No B2B wholesale orders settled yet.
                  </td>
                </tr>
              ) : (
                orders.slice(0, 5).map((ord) => (
                  <tr key={ord.id}>
                    <td className="font-mono text-xs font-semibold text-neutral-800">{ord.orderNumber}</td>
                    <td className="text-xs font-medium text-neutral-700">{ord.counterpartyName}</td>
                    <td className="text-xs text-neutral-800">{ord.details}</td>
                    <td className="text-xs font-semibold text-neutral-900">{ord.amount}</td>
                    <td className="text-right">
                      <span className="lumiere-order-status-badge completed">{ord.status}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
