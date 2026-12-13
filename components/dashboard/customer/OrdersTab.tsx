'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { OrderFilter } from '@/types/customer-dashboard';
import {
  apiRequest,
  ApiClientError,
  createIdempotencyKey,
} from '@/lib/client/api';
import SolitaireResaleModal, { ResaleItemTarget } from './SolitaireResaleModal';

interface ApiOrderItem {
  id: string;
  orderNumber: string;
  assetId: string;
  date: string;
  deliveredDate: string | null;
  itemName: string;
  cert: string;
  shape: string;
  carats: string;
  colorClarity: string;
  price: string;
  shopkeeperName: string;
  location: string;
  vaultReceipt: string | null;
  courier: string;
  trackingCode: string;
  estDelivery: string;
  insuranceVal: string;
  status: string;
  isCancelled: boolean;
  deliveryStatus: 'yet_to_receive' | 'received';
  steps: Array<{
    stage: string;
    label: string;
    description: string;
    timestamp?: string;
    status: 'completed' | 'active' | 'upcoming';
  }>;
  resaleStatus: 'in_vault' | 'listed_on_marketplace' | 'pending_approval' | 'resold_to_shopkeeper' | 'sold_on_marketplace';
  marketplaceListingId: string | null;
  resalePrice: string | null;
  buybackEligible: boolean;
  buybackPayoutPreview: string;
  buybackDate: string | null;
}

interface CustomerOrdersPayload {
  placed: ApiOrderItem[];
  received: ApiOrderItem[];
  resales: ApiOrderItem[];
  all: ApiOrderItem[];
}

interface OrdersTabProps {
  defaultFilter?: OrderFilter;
  onDataMutated?: () => void;
  onOpenMarketplace?: () => void;
}

export default function OrdersTab({ defaultFilter = 'placed', onDataMutated, onOpenMarketplace }: OrdersTabProps) {
  const [orderFilter, setOrderFilter] = useState<OrderFilter>(defaultFilter);
  const [data, setData] = useState<CustomerOrdersPayload>({
    placed: [],
    received: [],
    resales: [],
    all: [],
  });
  const [loading, setLoading] = useState(true);
  const [orderToCancel, setOrderToCancel] = useState<ApiOrderItem | null>(null);
  const [alertMsg, setAlertMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [resaleTargetItem, setResaleTargetItem] = useState<ResaleItemTarget | null>(null);

  const flash = (msg: string) => {
    setAlertMsg(msg);
    setTimeout(() => setAlertMsg(null), 7000);
  };

  const loadOrders = useCallback(async () => {
    try {
      const res = await apiRequest<CustomerOrdersPayload>('/api/v1/customer/orders');
      setData(res.data);
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'Unable to load orders.'}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const handleConfirmCancel = async () => {
    if (!orderToCancel) return;
    setBusyId(orderToCancel.id);
    try {
      await apiRequest(`/api/v1/customer/orders/${orderToCancel.id}/cancel`, {
        method: 'POST',
        idempotencyKey: createIdempotencyKey(`cancel-${orderToCancel.id}`),
        body: { reason: 'Cancelled by collector prior to Swiss vault handover' },
      });
      flash(`✓ Order #${orderToCancel.orderNumber} cancelled. Full escrow refund of ${orderToCancel.price} credited to your Swiss Cash Vault.`);
      setOrderToCancel(null);
      await loadOrders();
      onDataMutated?.();
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'Cancellation failed.'}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelist = async (order: ApiOrderItem) => {
    if (!order.marketplaceListingId) return;
    setBusyId(order.marketplaceListingId);
    try {
      await apiRequest(`/api/v1/customer/resales/${order.marketplaceListingId}`, {
        method: 'DELETE',
      });
      flash(`✓ ${order.itemName} delisted from the Retail Marketplace and returned to private vault custody.`);
      await loadOrders();
      onDataMutated?.();
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'Unable to delist stone.'}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenResale = (order: ApiOrderItem) => {
    setResaleTargetItem({
      id: order.id,
      orderNumber: order.orderNumber,
      assetId: order.assetId,
      itemName: order.itemName,
      shape: order.shape,
      carats: order.carats,
      cert: order.cert,
      price: order.price,
      buybackPayoutPreview: order.buybackPayoutPreview,
      shopkeeperName: order.shopkeeperName,
      location: order.location,
      colorClarity: order.colorClarity,
    });
  };

  const activePlacedCount = data.placed.filter((o) => !o.isCancelled).length;
  const inVaultCount = data.received.filter((o) => o.resaleStatus === 'in_vault').length;
  const resalesCount = data.resales.length;

  return (
    <div className="customer-orders-module">
      <div className="orders-filter-bar">
        <div className="orders-toggle-pills">
          <button
            type="button"
            className={`orders-pill-btn ${orderFilter === 'placed' ? 'active' : ''}`}
            onClick={() => setOrderFilter('placed')}
          >
            <span>Armored Transit / Placed</span>
            <span className="pill-counter">{activePlacedCount}</span>
          </button>
          <button
            type="button"
            className={`orders-pill-btn ${orderFilter === 'received' ? 'active' : ''}`}
            onClick={() => setOrderFilter('received')}
          >
            <span>In Vault Custody</span>
            <span className="pill-counter">{inVaultCount}</span>
          </button>
          <button
            type="button"
            className={`orders-pill-btn ${orderFilter === 'resales' ? 'active' : ''}`}
            onClick={() => setOrderFilter('resales')}
          >
            <span>Resales &amp; Buybacks</span>
            <span className="pill-counter">{resalesCount}</span>
          </button>
        </div>

        {onOpenMarketplace && (
          <button type="button" onClick={onOpenMarketplace} className="btn btn-primary btn-sm">
            ✦ Browse Retail Marketplace ➔
          </button>
        )}
      </div>

      {alertMsg && (
        <div className="order-cancel-alert-banner" style={{ marginBottom: '16px' }}>
          <span className="alert-icon">✦</span>
          <span className="alert-text">{alertMsg}</span>
          <button type="button" className="alert-dismiss-btn" onClick={() => setAlertMsg(null)}>✕</button>
        </div>
      )}

      {loading ? (
        <div className="dashboard-card" style={{ padding: '40px', textAlign: 'center' }}>
          <p className="card-sub-hint">Loading verified Swiss vault order ledger...</p>
        </div>
      ) : (
        <>
          {/* PLACED / IN-TRANSIT */}
          {orderFilter === 'placed' && (
            <div className="orders-cards-stack">
              {data.placed.length === 0 ? (
                <div className="dashboard-card" style={{ padding: '40px', textAlign: 'center' }}>
                  <p className="card-sub-hint">No orders currently in armored transit.</p>
                </div>
              ) : (
                data.placed.map((order) => (
                  <div key={order.id} className="dashboard-card" style={{ marginBottom: '18px' }}>
                    <div className="dashboard-card-header">
                      <div>
                        <span className="stone-cert">{order.orderNumber} • {order.cert}</span>
                        <h3 className="dashboard-card-title">{order.itemName}</h3>
                        <p className="card-sub-hint">
                          {order.carats} • {order.shape} • Offered by <strong>{order.shopkeeperName}</strong> • {order.courier} ({order.trackingCode})
                        </p>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <strong style={{ fontSize: '18px', fontFamily: 'Cinzel, serif', display: 'block' }}>{order.price}</strong>
                        <span className={`status-chip ${order.isCancelled ? 'cancelled' : 'vault'}`}>
                          {order.isCancelled ? 'Cancelled • Refunded' : order.status}
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', marginTop: '14px' }}>
                      {order.steps.map((step) => (
                        <div key={step.stage} style={{ padding: '10px', borderRadius: '8px', background: step.status === 'completed' ? 'rgba(30,77,62,0.12)' : step.status === 'active' ? 'rgba(197,168,128,0.18)' : 'rgba(0,0,0,0.03)', border: '1px solid rgba(0,0,0,0.08)' }}>
                          <strong style={{ fontSize: '11px', display: 'block' }}>
                            {step.status === 'completed' ? '✓ ' : step.status === 'active' ? '● ' : '○ '}
                            {step.label}
                          </strong>
                          <span style={{ fontSize: '10.5px', color: '#6B7280' }}>{step.description}</span>
                        </div>
                      ))}
                    </div>

                    {!order.isCancelled && (
                      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '14px' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm btn-cancel-order"
                          disabled={busyId === order.id}
                          onClick={() => setOrderToCancel(order)}
                        >
                          ✕ Cancel Order &amp; Refund Escrow
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* RECEIVED / IN VAULT */}
          {orderFilter === 'received' && (
            <div className="orders-cards-stack">
              {data.received.length === 0 ? (
                <div className="dashboard-card" style={{ padding: '40px', textAlign: 'center' }}>
                  <p className="card-sub-hint">No solitaires currently held in Swiss vault custody.</p>
                </div>
              ) : (
                data.received.map((order) => (
                  <div key={order.id} className="dashboard-card" style={{ marginBottom: '16px' }}>
                    <div className="dashboard-card-header">
                      <div>
                        <span className="stone-cert">{order.orderNumber} • {order.cert} • Receipt {order.vaultReceipt ?? 'Verified'}</span>
                        <h3 className="dashboard-card-title">{order.itemName}</h3>
                        <p className="card-sub-hint">
                          {order.carats} • {order.shape} • {order.location} • Origin: <strong>{order.shopkeeperName}</strong>
                        </p>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <strong style={{ fontSize: '18px', fontFamily: 'Cinzel, serif', display: 'block' }}>{order.price}</strong>
                        <span className="status-chip vault">
                          {order.resaleStatus === 'in_vault'
                            ? '✓ In Private Vault'
                            : order.resaleStatus === 'pending_approval'
                            ? `⏳ Pending Admin Review (${order.resalePrice})`
                            : order.resaleStatus === 'listed_on_marketplace'
                            ? `✦ Live on Marketplace (${order.resalePrice})`
                            : order.resaleStatus === 'resold_to_shopkeeper'
                            ? `✓ Bought Back (${order.resalePrice})`
                            : '✓ Sold on Exchange'}
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
                      {order.resaleStatus === 'in_vault' && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => handleOpenResale(order)}
                        >
                          ✦ Resell / 96% Buyback ➔
                        </button>
                      )}
                      {(order.resaleStatus === 'pending_approval' || order.resaleStatus === 'listed_on_marketplace') &&
                        order.marketplaceListingId && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={busyId === order.marketplaceListingId}
                            onClick={() => void handleDelist(order)}
                          >
                            Delist Back to Vault
                          </button>
                        )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* RESALES & BUYBACKS */}
          {orderFilter === 'resales' && (
            <div className="orders-cards-stack">
              {data.resales.length === 0 ? (
                <div className="dashboard-card" style={{ padding: '40px', textAlign: 'center' }}>
                  <p className="card-sub-hint">No active peer resales or boutique buybacks yet.</p>
                </div>
              ) : (
                data.resales.map((order) => (
                  <div key={order.id} className="dashboard-card" style={{ marginBottom: '16px' }}>
                    <div className="dashboard-card-header">
                      <div>
                        <span className="stone-cert">{order.orderNumber} • {order.cert}</span>
                        <h3 className="dashboard-card-title">{order.itemName}</h3>
                        <p className="card-sub-hint">
                          Original Acquisition: {order.price} • Channel: <strong>{order.resaleStatus.replace(/_/g, ' ')}</strong>
                        </p>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <strong style={{ fontSize: '18px', fontFamily: 'Cinzel, serif', display: 'block' }}>
                          {order.resalePrice ?? order.price}
                        </strong>
                        {(order.resaleStatus === 'pending_approval' || order.resaleStatus === 'listed_on_marketplace') &&
                          order.marketplaceListingId && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{ marginTop: '8px' }}
                              disabled={busyId === order.marketplaceListingId}
                              onClick={() => void handleDelist(order)}
                            >
                              Delist
                            </button>
                          )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}

      {/* Cancel Order Confirmation Modal */}
      {orderToCancel && (
        <div className="cancel-confirm-backdrop">
          <div className="cancel-confirm-modal" style={{ maxWidth: '480px' }}>
            <h4 className="confirm-title">CONFIRM ORDER CANCELLATION</h4>
            <p className="confirm-order-ref">
              {orderToCancel.orderNumber} • <strong>{orderToCancel.itemName}</strong>
            </p>
            <div className="confirm-refund-box">
              <span className="refund-label">FULL ESCROW REFUND</span>
              <span className="refund-val">{orderToCancel.price}</span>
              <span className="refund-note">
                Armored transit will be recalled and funds released atomically back into your Swiss Cash Vault.
              </span>
            </div>
            <div className="confirm-actions-row">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOrderToCancel(null)} disabled={busyId === orderToCancel.id}>
                Keep Order
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleConfirmCancel()} disabled={busyId === orderToCancel.id}>
                {busyId === orderToCancel.id ? 'Refunding...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Resale / Buyback Modal */}
      <SolitaireResaleModal
        item={resaleTargetItem}
        onClose={() => setResaleTargetItem(null)}
        onResaleComplete={(res) => {
          void loadOrders();
          onDataMutated?.();
          if (res.type === 'shopkeeper') {
            flash(`✓ 96% Boutique Buyback executed (${res.payoutAmount}) with ${res.shopkeeperName}.`);
          } else {
            flash(`⏳ Peer Resale submitted to Admin Curation Queue for ${res.payoutAmount}.`);
          }
        }}
      />
    </div>
  );
}
