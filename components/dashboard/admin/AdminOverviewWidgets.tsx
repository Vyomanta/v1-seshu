'use client';

import React from 'react';
import { AdminTabType } from '@/types/admin-dashboard';

interface MonthlyVolumePoint {
  month: string;
  amount: number;
  formatted: string;
  heightPct: number;
  isCurrent: boolean;
}

interface InventoryBreakdownSlice {
  category: string;
  count: number;
}

interface AdminRecentOrderItem {
  id: string;
  orderNumber: string;
  buyerName: string;
  itemName: string;
  price: string;
  status: string;
}

interface AdminOverviewWidgetsProps {
  onSelectTab: (tab: AdminTabType) => void;
  monthlyVolume?: MonthlyVolumePoint[];
  inventoryBreakdown?: InventoryBreakdownSlice[];
  recentOrders?: AdminRecentOrderItem[];
}

const DONUT_COLORS = ['#1B382B', '#5E7D6A', '#8BA694', '#C5D4C9', '#D6DDD8'];

const CATEGORY_LABELS: Record<string, string> = {
  SOLITAIRE: 'Solitaires',
  PARCEL: 'Parcels',
  RING: 'Rings',
  EARRINGS: 'Earrings',
  BRACELET: 'Bracelets',
  OTHER: 'Others',
};

const THUMBNAILS = [
  '/images/admin_assets/07_recent_order_diamond_thumbnail.png',
  '/images/admin_assets/06_recent_order_ring_thumbnail.png',
  '/images/admin_assets/08_recent_order_earrings_thumbnail.png',
  '/images/admin_assets/09_recent_order_bracelet_thumbnail.png',
];

function formatAxisTick(value: number): string {
  if (value <= 0) return '0';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}K`;
  return `${Math.round(value)}`;
}

function mapStatusBadge(status: string): { label: string; statusType: string } {
  switch (status) {
    case 'DELIVERED_CUSTODY':
      return { label: 'Delivered', statusType: 'completed' };
    case 'OUT_FOR_DELIVERY':
    case 'SHIPPED_ARMORED':
      return { label: 'In Transit', statusType: 'packed' };
    case 'VAULT_VERIFICATION':
      return { label: 'Verified', statusType: 'confirmed' };
    case 'CANCELLED':
      return { label: 'Cancelled', statusType: 'in-progress' };
    default:
      return { label: 'Order Placed', statusType: 'in-progress' };
  }
}

export default function AdminOverviewWidgets({
  onSelectTab,
  monthlyVolume = [],
  inventoryBreakdown = [],
  recentOrders = [],
}: AdminOverviewWidgetsProps) {
  const maxVal = Math.max(10000, ...monthlyVolume.map((m) => m.amount));
  const yTicks = [1, 0.83, 0.66, 0.5, 0.33, 0.16, 0].map((r) => formatAxisTick(maxVal * r));

  const totalItems = inventoryBreakdown.reduce((sum, item) => sum + item.count, 0);
  const circumference = 2 * Math.PI * 46;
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
    <div className="lumiere-overview-grid" aria-label="Master Vault Overview Grid">
      {/* 1. Platform Volume Bar Chart */}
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
            <h3 className="lumiere-card-title">Platform Clearing Volume</h3>
          </div>

          <div
            className="lumiere-dropdown-pill cursor-pointer"
            onClick={() => onSelectTab('orders')}
            title="Inspect Global Settlement Ledger"
          >
            <span>Last 6 Months</span>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polyline points="6 9 12 15 18 9" />
            </svg>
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
            <div className="lumiere-grid-line" style={{ bottom: '83%' }} />
            <div className="lumiere-grid-line" style={{ bottom: '66%' }} />
            <div className="lumiere-grid-line" style={{ bottom: '50%' }} />
            <div className="lumiere-grid-line" style={{ bottom: '33%' }} />
            <div className="lumiere-grid-line" style={{ bottom: '16%' }} />
            <div className="lumiere-grid-line" style={{ bottom: '0%' }} />

            <div className="lumiere-bars-row">
              {monthlyVolume.map((item) => (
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

      {/* 2. Vault Assets Summary Donut Chart */}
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
            <h3 className="lumiere-card-title">Registered Vault Assets</h3>
          </div>
        </div>

        <div className="lumiere-donut-body">
          <div className="lumiere-donut-chart-wrap">
            <svg viewBox="0 0 120 120" className="lumiere-donut-svg">
              {totalItems === 0 ? (
                <circle cx="60" cy="60" r="46" fill="transparent" stroke="#E5E0D5" strokeWidth="14" />
              ) : (
                donutSegments.map((seg) => (
                  <circle
                    key={seg.category}
                    cx="60"
                    cy="60"
                    r="46"
                    fill="transparent"
                    stroke={seg.color}
                    strokeWidth="14"
                    strokeDasharray={`${seg.length.toFixed(1)} ${circumference.toFixed(1)}`}
                    strokeDashoffset={seg.offset.toFixed(1)}
                    transform="rotate(-90 60 60)"
                  />
                ))
              )}
            </svg>

            <div className="lumiere-donut-center">
              <span className="lumiere-donut-total">{totalItems}</span>
              <span className="lumiere-donut-sub">Total Assets</span>
            </div>
          </div>

          <div className="lumiere-donut-legend">
            {donutSegments.length === 0 ? (
              <p className="text-xs text-neutral-500">No diamond assets registered yet.</p>
            ) : (
              donutSegments.map((seg) => (
                <div key={seg.category} className="lumiere-legend-item">
                  <span className="lumiere-legend-dot" style={{ background: seg.color }} />
                  <span className="lumiere-legend-name">{seg.label}</span>
                  <span className="lumiere-legend-val">
                    {seg.count} ({seg.pctText})
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* 3. Recent Retail Orders */}
      <section className="lumiere-card lumiere-orders-card">
        <div className="lumiere-card-header">
          <div className="lumiere-card-title-group">
            <span className="lumiere-card-icon">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
            </span>
            <h3 className="lumiere-card-title">Recent Retail Orders</h3>
          </div>

          <button
            type="button"
            className="lumiere-view-all-link"
            onClick={() => onSelectTab('orders')}
          >
            <span>View All</span>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        </div>

        <div className="lumiere-table-container">
          {displayOrders.length === 0 ? (
            <p className="lumiere-empty-cell">No retail orders recorded yet.</p>
          ) : (
            <table className="lumiere-table">
              <thead>
                <tr>
                  <th>ORDER ID</th>
                  <th>COLLECTOR</th>
                  <th>SOLITAIRE</th>
                  <th>AMOUNT</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {displayOrders.map((order, idx) => {
                  const badge = mapStatusBadge(order.status);
                  return (
                    <tr key={order.id}>
                      <td className="font-mono text-xs">{order.orderNumber}</td>
                      <td className="font-medium text-xs text-[#0B1B17]">{order.buyerName}</td>
                      <td>
                        <div className="lumiere-product-cell">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={THUMBNAILS[idx % THUMBNAILS.length]}
                            alt={order.itemName}
                            className="lumiere-product-thumb"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                          <span className="text-xs">{order.itemName}</span>
                        </div>
                      </td>
                      <td className="text-xs font-semibold text-[#0B1B17]">{order.price}</td>
                      <td>
                        <span className={`lumiere-status-badge ${badge.statusType}`}>
                          {badge.label}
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
