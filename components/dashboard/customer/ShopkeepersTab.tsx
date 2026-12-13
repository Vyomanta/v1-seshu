'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest, ApiClientError } from '@/lib/client/api';
import ShopkeeperChatModal, { ConnectedShopkeeperProfile } from './ShopkeeperChatModal';

interface ShopkeepersTabProps {
  onOrderMutated?: () => void;
}

export default function ShopkeepersTab({ onOrderMutated }: ShopkeepersTabProps) {
  const [shopkeepers, setShopkeepers] = useState<ConnectedShopkeeperProfile[]>([]);
  const [selectedShopkeeperId, setSelectedShopkeeperId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewFilter, setViewFilter] = useState<'all' | 'connected' | 'discover'>('all');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadShopkeepers = useCallback(async () => {
    try {
      const res = await apiRequest<ConnectedShopkeeperProfile[]>('/api/v1/customer/shopkeepers');
      setShopkeepers(res.data);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to load verified salons.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadShopkeepers();
  }, [loadShopkeepers]);

  const selectedShopkeeper = shopkeepers.find((s) => s.id === selectedShopkeeperId) ?? null;

  const connectedCount = shopkeepers.filter((s) => s.isConnected).length;
  const discoverCount = shopkeepers.filter((s) => !s.isConnected).length;

  const filteredShopkeepers = shopkeepers.filter((s) => {
    if (viewFilter === 'connected' && !s.isConnected) return false;
    if (viewFilter === 'discover' && s.isConnected) return false;

    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.location.toLowerCase().includes(q) ||
      s.badge.toLowerCase().includes(q) ||
      s.items.some((item) => item.itemName.toLowerCase().includes(q)) ||
      s.catalogItems.some(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.shape.toLowerCase().includes(q) ||
          item.cert.toLowerCase().includes(q)
      )
    );
  });

  return (
    <div className="customer-shopkeepers-module">
      <div className="shopkeepers-top-bar" style={{ flexWrap: 'wrap', gap: '14px' }}>
        <div>
          <h3 className="dashboard-card-title">VERIFIED MAISONS &amp; SHOPKEEPERS DIRECTORY</h3>
          <p className="card-sub-hint">
            Browse connected salons or discover new Admin-verified boutiques, inspect each store&apos;s live approved jewelry collection, place orders, or open a live B2C concierge chat.
          </p>
        </div>

        <div className="shopkeeper-search-box">
          <span className="search-icon">🔍</span>
          <input
            type="text"
            placeholder="Search boutique, city, or jewelry piece..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="search-input"
          />
        </div>
      </div>

      {/* Connected vs Discover New Filter Pills */}
      <div className="orders-toggle-pills" style={{ marginBottom: '18px', width: 'fit-content' }}>
        <button
          type="button"
          className={`orders-pill-btn ${viewFilter === 'all' ? 'active' : ''}`}
          onClick={() => setViewFilter('all')}
        >
          All Verified Boutiques ({shopkeepers.length})
        </button>
        <button
          type="button"
          className={`orders-pill-btn ${viewFilter === 'connected' ? 'active' : ''}`}
          onClick={() => setViewFilter('connected')}
        >
          My Connected Salons ({connectedCount})
        </button>
        <button
          type="button"
          className={`orders-pill-btn ${viewFilter === 'discover' ? 'active' : ''}`}
          onClick={() => setViewFilter('discover')}
        >
          ✦ Discover New Boutiques ({discoverCount})
        </button>
      </div>

      {errorMsg && (
        <div className="order-cancel-alert-banner" style={{ marginBottom: '16px' }}>
          <span className="alert-text">{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="dashboard-card" style={{ padding: '40px', textAlign: 'center' }}>
          <p className="card-sub-hint">Loading verified haute joaillerie salons...</p>
        </div>
      ) : filteredShopkeepers.length === 0 ? (
        <div className="dashboard-card" style={{ padding: '40px', textAlign: 'center' }}>
          <p className="card-sub-hint">
            {viewFilter === 'discover'
              ? 'You are already connected with every currently verified boutique. Newly onboarded salons from Admin will appear here automatically.'
              : 'No matching boutiques found for your search filter.'}
          </p>
        </div>
      ) : (
        <div className="shopkeepers-grid">
          {filteredShopkeepers.map((shopkeeper) => {
            const pendingCount = shopkeeper.items.filter(
              (item) => item.deliveryStatus === 'yet_to_receive' && !item.isCancelled
            ).length;

            return (
              <div
                key={shopkeeper.id}
                className="shopkeeper-card"
                onClick={() => setSelectedShopkeeperId(shopkeeper.id)}
                tabIndex={0}
                role="button"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') setSelectedShopkeeperId(shopkeeper.id);
                }}
              >
                <div className="card-top-row">
                  <div className="shopkeeper-avatar" style={{ background: 'rgba(30, 77, 62, 0.14)' }}>
                    {shopkeeper.avatarLetter}
                  </div>
                  <div className="shopkeeper-card-header-text">
                    <h4 className="shopkeeper-name">{shopkeeper.name}</h4>
                    <span className="shopkeeper-location">{shopkeeper.location}</span>
                  </div>
                </div>

                <div className="shopkeeper-badge-row">
                  <span className="status-chip vault">
                    {shopkeeper.isConnected ? shopkeeper.badge : '✦ New Verified Salon'}
                  </span>
                  <span className="shopkeeper-rating">★ {shopkeeper.rating.toFixed(2)} / 5.0</span>
                </div>

                <div className="shopkeeper-stats-box">
                  <div className="stat-col">
                    <span className="stat-label">LIVE COLLECTION</span>
                    <span className="stat-val">
                      {shopkeeper.catalogCount} {shopkeeper.catalogCount === 1 ? 'Piece' : 'Pieces'}
                    </span>
                  </div>
                  <div className="stat-divider" />
                  <div className="stat-col">
                    <span className="stat-label">YOUR ACQUISITIONS</span>
                    <span className="stat-val">
                      {shopkeeper.items.length > 0
                        ? `${shopkeeper.items.length} (${shopkeeper.totalSpent})`
                        : 'Not Connected Yet'}
                    </span>
                  </div>
                </div>

                <div className="shopkeeper-items-preview">
                  <div className="preview-header-line">
                    <span className="preview-label">
                      {shopkeeper.catalogItems.length > 0
                        ? 'AVAILABLE IN STORE COLLECTION:'
                        : 'YOUR PURCHASED SOLITAIRES:'}
                    </span>
                    {pendingCount > 0 && (
                      <span className="preview-transit-tag">{pendingCount} In Transit</span>
                    )}
                  </div>
                  <ul className="preview-items-list">
                    {shopkeeper.catalogItems.length > 0 ? (
                      shopkeeper.catalogItems.slice(0, 3).map((piece) => (
                        <li key={piece.id} className="preview-item-row">
                          <span className="item-bullet">◆</span>
                          <span className="item-name-preview">{piece.name}</span>
                          <span className="item-carats-preview">({piece.carats})</span>
                          <span className="item-tag-vault">{piece.price}</span>
                        </li>
                      ))
                    ) : shopkeeper.items.length > 0 ? (
                      shopkeeper.items.slice(0, 3).map((item) => (
                        <li key={item.id} className="preview-item-row">
                          <span className="item-bullet">✦</span>
                          <span className="item-name-preview">{item.itemName}</span>
                          <span className="item-carats-preview">({item.carats})</span>
                          {item.isCancelled ? (
                            <span className="item-tag-cancelled">Cancelled</span>
                          ) : item.deliveryStatus === 'yet_to_receive' ? (
                            <span className="item-tag-pending">In Transit</span>
                          ) : (
                            <span className="item-tag-vault">In Vault</span>
                          )}
                        </li>
                      ))
                    ) : (
                      <li className="preview-item-row">
                        <span className="item-name-preview" style={{ opacity: 0.7 }}>
                          Open boutique concierge to request bespoke pieces
                        </span>
                      </li>
                    )}
                  </ul>
                </div>

                <div className="shopkeeper-card-footer">
                  <span className="concierge-name-preview">
                    Concierge: <strong>{shopkeeper.conciergeName}</strong>
                  </span>
                  <span className="card-cta-link">Browse Collection • Chat ➔</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ShopkeeperChatModal
        shopkeeper={selectedShopkeeper}
        onClose={() => setSelectedShopkeeperId(null)}
        onRefreshParent={() => {
          void loadShopkeepers();
          onOrderMutated?.();
        }}
      />
    </div>
  );
}
