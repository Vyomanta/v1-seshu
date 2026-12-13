'use client';

import React from 'react';
import { ShopkeeperTabType } from '@/types/shopkeeper-dashboard';

interface MonthlyBarPoint {
  month: string;
  amount: number;
  formatted: string;
  heightPct: number;
  isCurrent: boolean;
}

interface InventoryCategorySlice {
  category: string;
  count: number;
}

interface RecentOrderItem {
  id: string;
  orderNumber: string;
  buyerName: string;
  itemName: string;
  price: string;
  status: string;
}

interface ShopkeeperOverviewTabProps {
  onSelectTab: (tab: ShopkeeperTabType) => void;
  monthlySales?: MonthlyBarPoint[];
  inventoryBreakdown?: InventoryCategorySlice[];
  recentOrders?: RecentOrderItem[];
}

const DONUT_COLORS = ['#102A20', '#4E7A68', '#7A8E85', '#C5A880', '#9E8047'];

const CATEGORY_LABELS: Record<string, string> = {
  SOLITAIRE: 'Solitaires',
  PARCEL: 'Parcels',
  RING: 'Rings',
  EARRINGS: 'Earrings',
  BRACELET: 'Bracelets',
  OTHER: 'Others',
};

const THUMBNAILS = [
  '/images/shopkeeper_assets/07_recent_order_diamond_thumbnail.png',
  '/images/shopkeeper_assets/06_recent_order_ring_thumbnail.png',
  '/images/shopkeeper_assets/08_recent_order_earrings_thumbnail.png',
  '/images/shopkeeper_assets/09_recent_order_bracelet_thumbnail.png',
];

function formatAxisTick(value: number): string {
  if (value <= 0) return '0';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}K`;
  return `${Math.round(value)}`;
}

function mapOrderStatusBadge(status: string): { label: string; badgeClass: string } {
  switch (status) {
    case 'DELIVERED_CUSTODY':
      return { label: 'Delivered', badgeClass: 'completed' };
    case 'OUT_FOR_DELIVERY':
    case 'SHIPPED_ARMORED':
      return { label: 'In Transit', badgeClass: 'packed' };
    case 'VAULT_VERIFICATION':
      return { label: 'Verified', badgeClass: 'confirmed' };
    case 'CANCELLED':
      return { label: 'Cancelled', badgeClass: 'in-progress' };
    default:
      return { label: 'Order Placed', badgeClass: 'in-progress' };
  }
}

export default function ShopkeeperOverviewTab({
  onSelectTab,
  monthlySales = [],
  inventoryBreakdown = [],
  recentOrders = [],
}: ShopkeeperOverviewTabProps) {
  const maxVal = Math.max(10000, ...monthlySales.map((m) => m.amount));
  const yTicks = [1, 0.83, 0.66, 0.5, 0.33, 0.16, 0].map((ratio) =>
    formatAxisTick(maxVal * ratio)
  );

  const totalItems = inventoryBreakdown.reduce((sum, item) => sum + item.count, 0);
  const circumference = 2 * Math.PI * 46; // ~289.03
  let cumulativeOffset = 0;
  const donutSegments = inventoryBreakdown.map((item, idx) => {
    const pct = totalItems > 0 ? item.count / totalItems : 0;
    const length = pct * circumference;
    const offset = -cumulativeOffset;
    cumulativeOffset += length;
    return {
      category: item.category,
      label: CATEGORY_LABELS[item.category] ?? item.category,
      count: item.count,
      pctText: `${(pct * 100).toFixed(1)}%`,
      color: DONUT_COLORS[idx % DONUT_COLORS.length],
      length,
      offset,
    };
  });

  const displayOrders = recentOrders.slice(0, 5);

  return (
    <div className="lumiere-overview-grid" aria-label="Shopkeeper Overview Grid">
      {/* 1. Sales Overview Bar Chart */}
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
            <h3 className="lumiere-card-title">Sales Overview</h3>
          </div>

          <div
            className="lumiere-dropdown-pill cursor-pointer"
            onClick={() => onSelectTab('orders')}
            title="View Full Salon Sales Ledger"
          >
            <span>Last 6 Months</span>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </div>
        </div>

        {/* Bar Chart Visual */}
        <div className="lumiere-barchart-container">
          <div className="lumiere-y-axis">
            {yTicks.map((tick, idx) => (
              <span key={`${tick}-${idx}`}>{tick}</span>
            ))}
          </div>

          <div className="lumiere-bars-track">
            <div className="lumiere-grid-line" style={{ bottom: '100%' }} />
            <div className="lumiere-grid-line" style={{ bottom: '83%' }} />
            <div className="lumiere-grid-line" style={{ bottom: '66%' }} />
            <div className="lumiere-grid-line" style={{ bottom: '50%' }} />
            <div className="lumiere-grid-line" style={{ bottom: '33%' }} />
            <div className="lumiere-grid-line" style={{ bottom: '16%' }} />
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

      {/* 2. Inventory Summary Donut Chart */}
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
            <h3 className="lumiere-card-title">Showroom Inventory</h3>
          </div>
        </div>

        <div className="lumiere-donut-body">
          <div className="lumiere-donut-chart-wrap">
            <svg viewBox="0 0 120 120" className="lumiere-donut-svg">
              {totalItems === 0 ? (
                <circle
                  cx="60"
                  cy="60"
                  r="46"
                  fill="transparent"
                  stroke="#E5E0D5"
                  strokeWidth="16"
                />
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
              <span className="lumiere-donut-lbl">In Showroom</span>
            </div>
          </div>

          <div className="lumiere-donut-legend">
            {donutSegments.length === 0 ? (
              <p className="text-xs text-neutral-500">No stones in showroom inventory yet.</p>
            ) : (
              donutSegments.map((seg) => (
                <div key={seg.category} className="lumiere-legend-row">
                  <div className="lumiere-legend-left">
                    <span className="lumiere-legend-dot" style={{ background: seg.color }} />
                    <span className="lumiere-legend-text">{seg.label}</span>
                  </div>
                  <span className="lumiere-legend-pct">
                    {seg.count} ({seg.pctText})
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* 3. Recent Salon Orders Table */}
      <section className="lumiere-card lumiere-orders-card">
        <div className="lumiere-card-header">
          <div className="lumiere-card-title-group">
            <span className="lumiere-card-icon">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
            </span>
            <h3 className="lumiere-card-title">Recent Salon Orders</h3>
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('orders')}
            className="lumiere-link-btn"
          >
            <span>View All</span>
            <span className="ml-1">➔</span>
          </button>
        </div>

        <div className="lumiere-table-container">
          {displayOrders.length === 0 ? (
            <p className="lumiere-empty-cell">
              No client orders recorded for your salon yet.
            </p>
          ) : (
            <table className="lumiere-table">
              <thead>
                <tr>
                  <th>Order ID</th>
                  <th>Client</th>
                  <th>Solitaire</th>
                  <th>Amount</th>
                  <th className="text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {displayOrders.map((ord, idx) => {
                  const statusMeta = mapOrderStatusBadge(ord.status);
                  return (
                    <tr key={ord.id}>
                      <td className="font-mono text-xs font-semibold text-neutral-800">{ord.orderNumber}</td>
                      <td className="text-xs font-medium text-neutral-700">{ord.buyerName}</td>
                      <td>
                        <div className="flex items-center gap-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={THUMBNAILS[idx % THUMBNAILS.length]}
                            alt={ord.itemName}
                            className="w-5 h-5 object-contain"
                          />
                          <span className="text-xs text-neutral-800 font-medium">{ord.itemName}</span>
                        </div>
                      </td>
                      <td className="text-xs font-semibold text-neutral-900">{ord.price}</td>
                      <td className="text-right">
                        <span className={`lumiere-order-status-badge ${statusMeta.badgeClass}`}>
                          {statusMeta.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}

