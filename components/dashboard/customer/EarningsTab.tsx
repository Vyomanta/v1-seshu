'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { EarningsTimeframe } from '@/types/customer-dashboard';
import { apiRequest } from '@/lib/client/api';

interface ApiEarningsResponse {
  timeframe: EarningsTimeframe;
  total: string;
  payoutsCleared: string;
  apy: string;
  breakdown: {
    appreciation: number;
    vaultYield: number;
    consignment: number;
    spreadRebates: number;
  };
  transactions: Array<{
    id: string;
    date: string;
    asset: string;
    category: string;
    rate: string;
    amount: string;
    status: 'Cleared' | 'Processing';
  }>;
}

export default function EarningsTab() {
  const [timeframe, setTimeframe] = useState<EarningsTimeframe>('month');
  const [customStart, setCustomStart] = useState('2026-10-01');
  const [customEnd, setCustomEnd] = useState('2026-12-31');
  const [data, setData] = useState<ApiEarningsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadEarnings = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ timeframe });
      if (timeframe === 'custom') {
        qs.set('start', customStart);
        qs.set('end', customEnd);
      }
      const res = await apiRequest<ApiEarningsResponse>(
        `/api/v1/customer/earnings?${qs.toString()}`
      );
      setData(res.data);
    } finally {
      setLoading(false);
    }
  }, [timeframe, customStart, customEnd]);

  useEffect(() => {
    void loadEarnings();
  }, [loadEarnings]);

  const breakdown = data?.breakdown ?? {
    appreciation: 0,
    vaultYield: 0,
    consignment: 0,
    spreadRebates: 0,
  };
  const breakdownSum =
    breakdown.appreciation +
      breakdown.vaultYield +
      breakdown.consignment +
      breakdown.spreadRebates || 1;

  return (
    <div className="customer-earnings-module">
      <div className="dashboard-card" style={{ marginBottom: '20px' }}>
        <div className="dashboard-card-header">
          <div>
            <h3 className="dashboard-card-title">SWISS VAULT YIELDS &amp; REALIZED EARNINGS</h3>
            <p className="card-sub-hint">Aggregated live from your private PostgreSQL custody yield ledger</p>
          </div>
          <div className="orders-toggle-pills" style={{ margin: 0 }}>
            {(['day', 'week', 'month', 'custom'] as EarningsTimeframe[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`orders-pill-btn ${timeframe === tf ? 'active' : ''}`}
                style={{ padding: '6px 12px', textTransform: 'capitalize' }}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>

        {timeframe === 'custom' && (
          <div style={{ display: 'flex', gap: '12px', marginTop: '12px', alignItems: 'center' }}>
            <input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} className="lumiere-form-input" />
            <span>to</span>
            <input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} className="lumiere-form-input" />
          </div>
        )}

        <div className="dashboard-metrics-grid" style={{ marginTop: '18px' }}>
          <div className="metric-card">
            <span className="metric-label">PERIOD EARNINGS</span>
            <span className="metric-value">{loading ? '—' : data?.total ?? '$0.00'}</span>
          </div>
          <div className="metric-card">
            <span className="metric-label">CLEARED PAYOUTS</span>
            <span className="metric-value">{loading ? '—' : data?.payoutsCleared ?? '$0.00'}</span>
          </div>
          <div className="metric-card">
            <span className="metric-label">BENCHMARK APY</span>
            <span className="metric-value">{data?.apy ?? '14.6% APY'}</span>
          </div>
        </div>

        {/* Breakdown bars */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginTop: '18px' }}>
          {[
            { label: 'Spot Appreciation', val: breakdown.appreciation },
            { label: 'Vault Custody Staking', val: breakdown.vaultYield },
            { label: 'Salon Consignment', val: breakdown.consignment },
            { label: 'Spread Rebates', val: breakdown.spreadRebates },
          ].map((b) => (
            <div key={b.label} style={{ padding: '12px', borderRadius: '10px', background: '#FAF8F5', border: '1px solid #E4DED2' }}>
              <span style={{ fontSize: '11px', color: '#6B7280', display: 'block' }}>{b.label}</span>
              <strong style={{ fontSize: '16px', fontFamily: 'Cinzel, serif' }}>${b.val.toLocaleString()}</strong>
              <span style={{ fontSize: '10px', color: '#1E4D3E', display: 'block' }}>
                {Math.round((b.val / breakdownSum) * 100)}% share
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="dashboard-card">
        <div className="dashboard-card-header">
          <h3 className="dashboard-card-title">CLEARED YIELD TRANSACTIONS</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="lumiere-luxury-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Vault Asset</th>
                <th>Category</th>
                <th>Benchmark Rate</th>
                <th>Credit</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {(data?.transactions ?? []).length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '24px', color: '#6B7280' }}>
                    No yield entries recorded in this timeframe.
                  </td>
                </tr>
              ) : (
                (data?.transactions ?? []).map((tx) => (
                  <tr key={tx.id}>
                    <td>{tx.date}</td>
                    <td><strong>{tx.asset}</strong></td>
                    <td>{tx.category}</td>
                    <td>{tx.rate}</td>
                    <td><strong style={{ color: '#047857' }}>{tx.amount}</strong></td>
                    <td><span className="lumiere-status-chip approved">{tx.status}</span></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
