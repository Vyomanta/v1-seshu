'use client';

import React from 'react';
import { CustomerTabType } from '@/types/customer-dashboard';

export interface CustomerMonthlyPoint {
  month: string;
  valueDollars: number;
  formatted: string;
  heightPct: number;
  isCurrent: boolean;
}

export interface CustomerRecentOrderRow {
  id: string;
  orderNumber: string;
  itemName: string;
  carats: string;
  date: string;
  price: string;
  status: string;
  shopkeeperName: string;
}

interface OverviewTabProps {
  onSelectTab: (tab: CustomerTabType) => void;
  totalEarnings?: string;
  monthlyEarnings?: CustomerMonthlyPoint[];
  yieldBreakdown?: {
    appreciation: number;
    vaultYield: number;
    consignment: number;
    spreadRebates: number;
  };
  recentOrders?: CustomerRecentOrderRow[];
}

const CIRCUMFERENCE = 289;
const THUMB_ICONS = [
  '/images/dashboard_assets/03_round_diamond_thumbnail.png',
  '/images/dashboard_assets/04_round_diamond_thumbnail_alt.png',
  '/images/dashboard_assets/05_diamond_thumbnail.png',
  '/images/dashboard_assets/06_pear_diamond_thumbnail.png',
];

export default function OverviewTab({
  onSelectTab,
  totalEarnings = '$0.00',
  monthlyEarnings = [],
  yieldBreakdown = { appreciation: 0, vaultYield: 0, consignment: 0, spreadRebates: 0 },
  recentOrders = [],
}: OverviewTabProps) {
  const maxVal = Math.max(...monthlyEarnings.map((m) => m.valueDollars), 1000);
  const yTicks = [1, 0.75, 0.5, 0.25, 0].map((f) => {
    const v = Math.round(maxVal * f);
    return v >= 1000 ? `${Math.round(v / 1000)}K` : `${v}`;
  });

  const segments = [
    { label: 'Market Capital Gain', value: yieldBreakdown.appreciation, color: '#102A20' },
    { label: 'Vault Custody Staking', value: yieldBreakdown.vaultYield, color: '#4E7A68' },
    { label: 'Salon Consignments', value: yieldBreakdown.consignment, color: '#C5A880' },
    { label: 'Liquidity Spread Rebates', value: yieldBreakdown.spreadRebates, color: '#7A8E85' },
  ];
  const totalYieldDollars = segments.reduce((s, x) => s + x.value, 0);

  let cumulativeOffset = 0;
  const donutSegments = segments.map((seg) => {
    const pct = totalYieldDollars > 0 ? seg.value / totalYieldDollars : 0.25;
    const len = pct * CIRCUMFERENCE;
    const offset = -cumulativeOffset;
    cumulativeOffset += len;
    return { ...seg, pctDisplay: totalYieldDollars > 0 ? `${(pct * 100).toFixed(1)}%` : '0.0%', len, offset };
  });

  return (
    <div className="lumiere-overview-grid" aria-label="Overview Analytics Grid">
      {/* 1. Earnings Overview Bar Chart */}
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
            <h3 className="lumiere-card-title">Earnings Overview</h3>
          </div>

          <div
            className="lumiere-dropdown-pill cursor-pointer"
            onClick={() => onSelectTab('earnings')}
            title="View Earnings Ledger"
          >
            <span>Last 6 Months</span>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </div>
        </div>

        <div className="lumiere-barchart-container">
          <div className="lumiere-y-axis">
            {yTicks.map((lbl, idx) => (
              <span key={idx}>{lbl}</span>
            ))}
          </div>

          <div className="lumiere-bars-track">
            <div className="lumiere-grid-line" style={{ bottom: '100%' }} />
            <div className="lumiere-grid-line" style={{ bottom: '75%' }} />
            <div className="lumiere-grid-line" style={{ bottom: '50%' }} />
            <div className="lumiere-grid-line" style={{ bottom: '25%' }} />
            <div className="lumiere-grid-line" style={{ bottom: '0%' }} />

            <div className="lumiere-bars-row">
              {monthlyEarnings.map((item) => (
                <div key={item.month} className="lumiere-bar-col">
                  <div className="lumiere-bar-wrapper">
                    <div
                      className={`lumiere-bar-fill ${item.isCurrent ? 'active' : ''}`}
                      style={{ height: `${item.heightPct}%` }}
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

      {/* 2. Earnings Breakdown Donut Chart */}
      <section className="lumiere-card lumiere-donut-card">
        <div className="lumiere-card-header">
          <div className="lumiere-card-title-group">
            <span className="lumiere-card-icon">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 2a10 10 0 0 1 10 10h-10z" />
              </svg>
            </span>
            <h3 className="lumiere-card-title">Earnings Breakdown</h3>
          </div>
        </div>

        <div className="lumiere-donut-body">
          <div className="lumiere-donut-chart-wrap">
            <svg viewBox="0 0 120 120" className="lumiere-donut-svg">
              {donutSegments.map((seg) => (
                <circle
                  key={seg.label}
                  cx="60"
                  cy="60"
                  r="46"
                  fill="transparent"
                  stroke={seg.color}
                  strokeWidth="16"
                  strokeDasharray={`${seg.len.toFixed(1)} ${CIRCUMFERENCE}`}
                  strokeDashoffset={seg.offset.toFixed(1)}
                  transform="rotate(-90 60 60)"
                />
              ))}
            </svg>

            <div className="lumiere-donut-center">
              <span className="lumiere-donut-val" style={{ fontSize: '13px' }}>{totalEarnings}</span>
              <span className="lumiere-donut-lbl">Cleared</span>
            </div>
          </div>

          <div className="lumiere-donut-legend">
            {donutSegments.map((seg) => (
              <div key={seg.label} className="lumiere-legend-row">
                <div className="lumiere-legend-left">
                  <span className="lumiere-legend-dot" style={{ background: seg.color }} />
                  <span className="lumiere-legend-text">{seg.label}</span>
                </div>
                <span className="lumiere-legend-pct">{seg.pctDisplay}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Recent Orders Table (100% Real PostgreSQL Orders) */}
      <section className="lumiere-card lumiere-orders-card">
        <div className="lumiere-card-header">
          <div className="lumiere-card-title-group">
            <span className="lumiere-card-icon">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
            </span>
            <h3 className="lumiere-card-title">Recent Orders</h3>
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
                <th>Order Ref</th>
                <th>Solitaire</th>
                <th>Maison / Seller</th>
                <th>Date</th>
                <th>Amount</th>
                <th className="text-right">Status</th>
              </tr>
            </thead>
            <tbody>
              {recentOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '24px', color: '#6B7280', fontSize: '12px' }}>
                    No orders yet. Visit the Retail Marketplace to acquire your first certified solitaire.
                  </td>
                </tr>
              ) : (
                recentOrders.map((ord, idx) => (
                  <tr key={ord.id}>
                    <td className="font-mono text-xs font-semibold text-neutral-800">{ord.orderNumber}</td>
                    <td>
                      <div className="flex items-center gap-2.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={THUMB_ICONS[idx % THUMB_ICONS.length]}
                          alt="Diamond thumbnail"
                          className="w-5 h-5 object-contain"
                        />
                        <span className="text-xs text-neutral-700" title={ord.itemName}>
                          {ord.itemName} ({ord.carats})
                        </span>
                      </div>
                    </td>
                    <td className="text-xs text-neutral-600">{ord.shopkeeperName}</td>
                    <td className="text-xs text-neutral-600">{ord.date}</td>
                    <td className="text-xs font-semibold text-neutral-900">{ord.price}</td>
                    <td className="text-right">
                      <span className="lumiere-status-badge cleared">{ord.status.replace(/_/g, ' ')}</span>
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
