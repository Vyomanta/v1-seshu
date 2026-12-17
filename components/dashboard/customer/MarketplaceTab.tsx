'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { DiamondShape } from '@/types/marketplace';
import {
  apiRequest,
  ApiClientError,
  createIdempotencyKey,
} from '@/lib/client/api';
import MarketplaceSubscriptionModal, {
  MarketplaceSubscriptionState,
} from './MarketplaceSubscriptionModal';

interface ApiMarketplaceListing {
  id: string;
  referenceCode: string;
  assetId: string;
  name: string;
  shape: string;
  carats: string;
  caratsNum: number;
  colorClarity: string;
  cert: string;
  price: string;
  priceNum: number;
  channel: 'BOUTIQUE_PRIMARY' | 'COLLECTOR_RESALE';
  isCollectorResale: boolean;
  offeredByLabel: string;
  provenanceSalon: string;
  location: string;
  symmetry: string;
  fluorescence: string;
  description: string;
  status: string;
}

const SHAPES: (DiamondShape | 'All')[] = [
  'All',
  'Round Brilliant',
  'Cushion',
  'Emerald',
  'Radiant',
  'Oval',
  'Pear',
  'Marquise',
  'Asscher',
];

interface MarketplaceTabProps {
  cashVaultAvailable?: string;
  onOrderAcquired: () => void;
  onViewOrders: () => void;
}

export default function MarketplaceTab({
  cashVaultAvailable,
  onOrderAcquired,
  onViewOrders,
}: MarketplaceTabProps) {
  const [products, setProducts] = useState<ApiMarketplaceListing[]>([]);
  const [totalLiquidity, setTotalLiquidity] = useState('$0');
  const [liveCount, setLiveCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedShape, setSelectedShape] = useState<DiamondShape | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [channelFilter, setChannelFilter] = useState<'all' | 'maisons' | 'collector'>('all');
  const [sortBy, setSortBy] = useState<'price_desc' | 'price_asc' | 'carats_desc'>('price_desc');

  const [selectedProduct, setSelectedProduct] = useState<ApiMarketplaceListing | null>(null);
  const [pendingAcquireProduct, setPendingAcquireProduct] = useState<ApiMarketplaceListing | null>(null);
  const [deliveryChoice, setDeliveryChoice] = useState<'vault' | 'courier'>('vault');
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [purchasedOrderInfo, setPurchasedOrderInfo] = useState<{
    orderNumber: string;
    name: string;
    delivery: string;
  } | null>(null);

  const [subscription, setSubscription] = useState<MarketplaceSubscriptionState | null>(null);
  const [subscriptionLoading, setSubscriptionLoading] = useState(true);
  const [showSubModal, setShowSubModal] = useState(false);
  const [subModalReason, setSubModalReason] = useState<string | null>(null);
  const [subBannerSuccess, setSubBannerSuccess] = useState<string | null>(null);

  const loadSubscription = useCallback(async () => {
    setSubscriptionLoading(true);
    try {
      const res = await apiRequest<MarketplaceSubscriptionState>('/api/v1/customer/subscription');
      setSubscription(res.data);
    } catch {
      setSubscription(null);
    } finally {
      setSubscriptionLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSubscription();
  }, [loadSubscription]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams();
      if (selectedShape !== 'All') qs.set('shape', selectedShape);
      if (channelFilter !== 'all') qs.set('channel', channelFilter);
      if (searchQuery.trim()) qs.set('search', searchQuery.trim());
      qs.set('sort', sortBy);

      const res = await apiRequest<
        ApiMarketplaceListing[],
        { totalLiquidityFormatted?: string; liveCount?: number }
      >(`/api/v1/marketplace/listings?${qs.toString()}`);

      setProducts(res.data);
      setTotalLiquidity(res.meta?.totalLiquidityFormatted ?? '$0');
      setLiveCount(res.meta?.liveCount ?? res.data.length);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Unable to load curated marketplace listings.'
      );
    } finally {
      setLoading(false);
    }
  }, [selectedShape, channelFilter, searchQuery, sortBy]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleConfirmPurchase = async () => {
    if (!selectedProduct) return;
    setSubmitting(true);
    setCheckoutError(null);
    try {
      const res = await apiRequest<{ orderNumber: string }>(
        `/api/v1/marketplace/listings/${selectedProduct.id}/acquire`,
        {
          method: 'POST',
          idempotencyKey: createIdempotencyKey(`acq-${selectedProduct.id}`),
          body: {
            deliveryPreference:
              deliveryChoice === 'courier' ? 'ARMORED_COURIER' : 'SWISS_FREEPORT_VAULT',
          },
        }
      );

      setPurchasedOrderInfo({
        orderNumber: res.data.orderNumber,
        name: selectedProduct.name,
        delivery:
          deliveryChoice === 'courier'
            ? 'Ferrari Armored Logistics Dedicated Transport'
            : 'Swiss Freeport Vault Custody',
      });
      setSelectedProduct(null);
      await loadData();
      onOrderAcquired();
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 403 && /marketplace pass/i.test(err.message)) {
        setPendingAcquireProduct(selectedProduct);
        setSelectedProduct(null);
        setSubModalReason(err.message);
        setShowSubModal(true);
      } else {
        setCheckoutError(
          err instanceof ApiClientError ? err.message : 'Unable to lock escrow for acquisition.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="customer-marketplace-embedded">
      {/* Header Summary Card */}
      <section className="lumiere-card" style={{ marginBottom: '20px' }}>
        <div className="lumiere-card-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 className="lumiere-card-title">LUMIÈRE CURATED RETAIL &amp; SECONDARY MARKETPLACE</h3>
            <p className="lumiere-report-subtitle" style={{ margin: '4px 0 0' }}>
              100% GIA/IGI certified solitaires uploaded by verified Maisons and approved by Master Admin Governance ({liveCount} live • {totalLiquidity} liquidity).
            </p>
          </div>
          {cashVaultAvailable && (
            <span className="lumiere-status-chip approved">
              Available Swiss Cash Vault: {cashVaultAvailable}
            </span>
          )}
        </div>

        {/* Customer Marketplace Pass Subscription Bar */}
        {!subscriptionLoading && (
          <div
            style={{
              marginTop: '14px',
              padding: '12px 16px',
              borderRadius: '12px',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              background: subscription?.active ? '#EDF7F2' : '#FDF8EC',
              border: subscription?.active ? '1px solid #B7E0CB' : '1px solid #E5D09D',
            }}
          >
            {subscription?.active ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '3px 10px',
                      borderRadius: '999px',
                      background: '#0B1B17',
                      color: '#A7F3D0',
                      fontSize: '10.5px',
                      fontWeight: 700,
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                    }}
                  >
                    ✓ Marketplace Pass Active
                  </span>
                  <span style={{ fontSize: '12px', color: '#14382A', fontWeight: 500 }}>
                    {subscription.subscription?.plan === 'ANNUAL'
                      ? 'Annual Pass ($490/yr)'
                      : 'Monthly Pass ($49/mo)'}
                    {subscription.subscription?.currentPeriodEnd
                      ? ` · Valid until ${new Date(
                          subscription.subscription.currentPeriodEnd
                        ).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}`
                      : ''}
                  </span>
                </div>
                <span style={{ fontSize: '11.5px', color: '#1E5B43', fontWeight: 600 }}>
                  Buying &amp; Peer Resale Unlocked
                </span>
              </>
            ) : (
              <>
                <div>
                  <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#5F430E' }}>
                    ✦ Lumière Retail Marketplace Pass Required to Buy or Resell Diamonds
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#7A5B1F', marginTop: '2px' }}>
                    Browse freely anytime. Activate a Collector Pass ($49/mo or $490/yr via Razorpay) to lock escrow acquisitions or list stones for peer resale.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSubModalReason(null);
                    setShowSubModal(true);
                  }}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '10px',
                    border: 'none',
                    background: '#0B1B17',
                    color: '#FAF8F5',
                    fontSize: '11.5px',
                    fontWeight: 600,
                    letterSpacing: '0.03em',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Subscribe ($49/mo) via Razorpay ➔
                </button>
              </>
            )}
          </div>
        )}

        {subBannerSuccess && (
          <div
            style={{
              marginTop: '10px',
              padding: '10px 14px',
              borderRadius: '10px',
              background: '#ECFDF5',
              border: '1px solid #A7F3D0',
              color: '#065F46',
              fontSize: '12px',
              fontWeight: 600,
            }}
          >
            {subBannerSuccess}
          </div>
        )}

        {/* Search, Channel & Sort Controls */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', marginTop: '16px' }}>
          <input
            type="text"
            placeholder="Search diamond name, GIA cert, boutique, color..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="lumiere-form-input"
            style={{ flex: '1 1 260px' }}
          />

          <div className="orders-toggle-pills" style={{ margin: 0 }}>
            <button
              type="button"
              className={`orders-pill-btn ${channelFilter === 'all' ? 'active' : ''}`}
              onClick={() => setChannelFilter('all')}
              style={{ padding: '7px 12px', fontSize: '11px' }}
            >
              All ({liveCount})
            </button>
            <button
              type="button"
              className={`orders-pill-btn ${channelFilter === 'maisons' ? 'active' : ''}`}
              onClick={() => setChannelFilter('maisons')}
              style={{ padding: '7px 12px', fontSize: '11px' }}
            >
              Boutique Maisons
            </button>
            <button
              type="button"
              className={`orders-pill-btn ${channelFilter === 'collector' ? 'active' : ''}`}
              onClick={() => setChannelFilter('collector')}
              style={{ padding: '7px 12px', fontSize: '11px' }}
            >
              ✦ Collector Resales
            </button>
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'price_desc' | 'price_asc' | 'carats_desc')}
            className="lumiere-form-input"
            style={{ width: 'auto' }}
            aria-label="Sort listings"
          >
            <option value="price_desc">Price: High to Low</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="carats_desc">Carats: Largest First</option>
          </select>
        </div>

        {/* Shape Filter Pills */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '12px' }}>
          {SHAPES.map((shape) => (
            <button
              key={shape}
              type="button"
              onClick={() => setSelectedShape(shape)}
              className={`lumiere-subnav-btn ${selectedShape === shape ? 'active' : ''}`}
              style={{ padding: '5px 12px', fontSize: '11px' }}
            >
              {shape}
            </button>
          ))}
        </div>
      </section>

      {errorMsg && (
        <div className="order-cancel-alert-banner" style={{ marginBottom: '16px' }}>
          <span className="alert-text">{errorMsg}</span>
        </div>
      )}

      {/* Curated Solitaire Cards Grid */}
      {loading ? (
        <div className="lumiere-card" style={{ textAlign: 'center', padding: '48px' }}>
          <p className="lumiere-report-subtitle">Loading GIA-verified solitaires...</p>
        </div>
      ) : products.length === 0 ? (
        <div className="lumiere-card" style={{ textAlign: 'center', padding: '48px' }}>
          <h4 style={{ fontFamily: 'Cinzel, serif', marginBottom: '6px' }}>No Matching Solitaires</h4>
          <p className="lumiere-report-subtitle">
            No Admin-approved listings match your current filters. New uploads from verified Maisons appear here automatically upon approval.
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: '18px' }}>
          {products.map((product) => (
            <div
              key={product.id}
              className="lumiere-card"
              style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', marginBottom: 0 }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px' }}>
                  <span className="lumiere-status-chip showcase" style={{ fontSize: '10px' }}>
                    ◆ {product.shape}
                  </span>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    {product.isCollectorResale && (
                      <span className="lumiere-status-chip pending" style={{ fontSize: '10px' }}>
                        ✦ Peer Resale
                      </span>
                    )}
                    <span className="lumiere-cert-pill" style={{ fontSize: '10px' }}>{product.cert}</span>
                  </div>
                </div>

                <span style={{ fontSize: '11px', fontWeight: 700, color: '#9E8047', letterSpacing: '0.06em' }}>
                  {product.carats} • {product.colorClarity}
                </span>
                <h4 style={{ fontFamily: 'Cinzel, serif', fontSize: '17px', color: '#0B1B17', margin: '4px 0 8px' }}>
                  {product.name}
                </h4>
                <p style={{ fontSize: '12px', color: '#4A5650', lineHeight: 1.5, marginBottom: '12px' }}>
                  {product.description}
                </p>

                <div style={{ padding: '10px 12px', borderRadius: '10px', background: '#FAF8F5', border: '1px solid #E4DED2', fontSize: '11.5px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#6B7280' }}>{product.isCollectorResale ? 'Seller (Masked):' : 'Boutique Maison:'}</span>
                    <strong style={{ color: '#111A16' }}>{product.offeredByLabel}</strong>
                  </div>
                  {product.isCollectorResale && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#6B7280' }}>Origin Provenance:</span>
                      <span style={{ color: '#111A16' }}>{product.provenanceSalon}</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#6B7280' }}>Depository:</span>
                    <span style={{ color: '#111A16' }}>{product.location}</span>
                  </div>
                </div>
              </div>

              <div style={{ marginTop: '16px', paddingTop: '12px', borderTop: '1px solid #ECE7DD', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span style={{ fontSize: '9.5px', letterSpacing: '0.08em', color: '#7D8C83', display: 'block', textTransform: 'uppercase' }}>
                    {product.isCollectorResale ? 'Secondary Ask' : 'Acquisition Price'}
                  </span>
                  <strong style={{ fontFamily: 'Cinzel, serif', fontSize: '18px', color: '#0B1B17' }}>
                    {product.price}
                  </strong>
                </div>
                <button
                  type="button"
                  className="lumiere-hero-btn"
                  style={{ padding: '8px 16px', fontSize: '11.5px' }}
                  onClick={() => {
                    setCheckoutError(null);
                    if (!subscriptionLoading && !subscription?.active) {
                      setPendingAcquireProduct(product);
                      setSubModalReason(
                        `Activate your Lumière Marketplace Pass ($49/mo or $490/yr) to acquire ${product.name}.`
                      );
                      setShowSubModal(true);
                      return;
                    }
                    setSelectedProduct(product);
                  }}
                >
                  {!subscriptionLoading && !subscription?.active ? 'Unlock to Acquire ➔' : 'Acquire ➔'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Acquisition Escrow Checkout Modal */}
      {selectedProduct && (
        <div className="shopkeeper-modal-overlay" onClick={() => !submitting && setSelectedProduct(null)}>
          <div
            className="shopkeeper-modal-dialog"
            style={{ maxWidth: '640px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shopkeeper-modal-header" style={{ flexShrink: 0 }}>
              <div className="modal-title-row">
                <h3 className="shopkeeper-modal-name">ACQUIRE CERTIFIED SOLITAIRE</h3>
                <span className="status-chip vault">Escrow Protected</span>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => !submitting && setSelectedProduct(null)}>✕</button>
            </div>

            <div className="modal-scrollable-body" style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: '18px', overflowY: 'auto', flex: 1 }}>
              {checkoutError && (
                <div style={{ padding: '10px 14px', borderRadius: '8px', background: 'rgba(220,38,38,0.2)', border: '1px solid rgba(248,113,113,0.5)', color: '#fecaca', fontSize: '12px' }}>
                  {checkoutError}
                </div>
              )}

              <div className="item-spec-summary-box">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <h4 style={{ fontFamily: 'Cinzel, serif', fontSize: '18px', color: '#ffffff', margin: '0 0 6px' }}>
                      {selectedProduct.name}
                    </h4>
                    <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.7)' }}>
                      {selectedProduct.carats} • {selectedProduct.shape} • {selectedProduct.colorClarity}
                    </span>
                  </div>
                  <span className="cert-pill">{selectedProduct.cert}</span>
                </div>
              </div>

              <div className="confirm-refund-box" style={{ margin: 0 }}>
                <span className="refund-label">TOTAL ACQUISITION PRICE (SWISS BONDED ESCROW)</span>
                <span className="refund-val">{selectedProduct.price}</span>
                <span className="refund-note">
                  Funds are locked atomically in your Swiss Cash Vault until Admin Custodian verifies physical custody handover.
                </span>
              </div>

              <div className="handover-options-group">
                <span className="options-title">SELECT CUSTODY / DELIVERY PREFERENCE:</span>
                <label className={`handover-radio-card ${deliveryChoice === 'vault' ? 'selected' : ''}`}>
                  <input type="radio" name="handover" checked={deliveryChoice === 'vault'} onChange={() => setDeliveryChoice('vault')} />
                  <div>
                    <strong style={{ color: '#ffffff', display: 'block', fontSize: '12px' }}>
                      Swiss Freeport Custody ({selectedProduct.location})
                    </strong>
                    <span style={{ fontSize: '10.5px', color: 'rgba(255,255,255,0.6)' }}>
                      Bonded safe depository with zero import tariffs and Lloyd’s insurance.
                    </span>
                  </div>
                </label>
                <label className={`handover-radio-card ${deliveryChoice === 'courier' ? 'selected' : ''}`}>
                  <input type="radio" name="handover" checked={deliveryChoice === 'courier'} onChange={() => setDeliveryChoice('courier')} />
                  <div>
                    <strong style={{ color: '#ffffff', display: 'block', fontSize: '12px' }}>
                      Ferrari Armored Logistics Dedicated Transport
                    </strong>
                    <span style={{ fontSize: '10.5px', color: 'rgba(255,255,255,0.6)' }}>
                      Direct high-security convoy delivery with satellite tracking and diplomatic seal.
                    </span>
                  </div>
                </label>
              </div>
            </div>

            <div className="modal-sticky-footer" style={{ padding: '16px 24px', borderTop: '1px solid rgba(255,255,255,0.1)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0, background: '#090d14' }}>
              <div>
                <span style={{ fontSize: '9px', color: 'rgba(255,255,255,0.5)', display: 'block' }}>ESCROW TOTAL</span>
                <strong style={{ fontSize: '16px', color: '#ffffff', fontFamily: 'Cinzel, serif' }}>{selectedProduct.price}</strong>
              </div>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelectedProduct(null)} disabled={submitting}>
                  Cancel
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleConfirmPurchase()} disabled={submitting}>
                  {submitting ? 'Locking Escrow...' : 'Confirm Acquisition • Lock Escrow ➔'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {purchasedOrderInfo && (
        <div className="cancel-confirm-backdrop">
          <div className="cancel-confirm-modal" style={{ maxWidth: '520px' }}>
            <div className="confirm-icon">✓</div>
            <h4 className="confirm-title">ACQUISITION LOCKED IN ESCROW</h4>
            <p className="confirm-order-ref">
              Order #{purchasedOrderInfo.orderNumber} • <strong>{purchasedOrderInfo.name}</strong>
            </p>
            <div className="confirm-refund-box">
              <span className="refund-label">DELIVERY PREFERENCE</span>
              <span className="refund-val" style={{ fontSize: '15px' }}>{purchasedOrderInfo.delivery}</span>
              <span className="refund-note">
                Your order is now live in the Boutique&apos;s fulfillment queue and in your Orders &amp; Tracking ledger.
              </span>
            </div>
            <div className="confirm-actions-row">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPurchasedOrderInfo(null)}>
                Continue Browsing
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setPurchasedOrderInfo(null);
                  onViewOrders();
                }}
              >
                Track My Order ➔
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Razorpay Marketplace Subscription Modal */}
      <MarketplaceSubscriptionModal
        open={showSubModal}
        reason={subModalReason}
        onClose={() => {
          setShowSubModal(false);
          setPendingAcquireProduct(null);
        }}
        onActivated={(activeSub) => {
          setSubscription(activeSub);
          setShowSubModal(false);
          setSubModalReason(null);
          setSubBannerSuccess(
            '✓ Lumière Retail Marketplace Pass activated via Razorpay. Buying and peer resale are now unlocked.'
          );
          if (pendingAcquireProduct) {
            setSelectedProduct(pendingAcquireProduct);
            setPendingAcquireProduct(null);
          }
        }}
      />
    </div>
  );
}
