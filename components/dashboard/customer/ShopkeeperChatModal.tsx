'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  apiRequest,
  ApiClientError,
  createIdempotencyKey,
} from '@/lib/client/api';
import SolitaireResaleModal, { ResaleItemTarget } from './SolitaireResaleModal';
import MarketplaceSubscriptionModal from './MarketplaceSubscriptionModal';
import './shopkeeper-modal-polish.css';

export interface BoutiqueCatalogListing {
  id: string;
  referenceCode: string;
  assetId: string;
  name: string;
  shape: string;
  carats: string;
  colorClarity: string;
  cert: string;
  price: string;
  location: string;
  symmetry: string;
  fluorescence: string;
  description: string;
}

export interface ConnectedShopkeeperProfile {
  id: string;
  code: string;
  name: string;
  badge: string;
  location: string;
  rating: number;
  isConnected: boolean;
  catalogCount: number;
  catalogItems: BoutiqueCatalogListing[];
  ordersCount: number;
  totalSpent: string;
  avatarLetter: string;
  conciergeName: string;
  conciergeRole: string;
  responseSpeed: string;
  chatThreadId: string | null;
  items: Array<{
    id: string;
    orderNumber: string;
    assetId: string;
    itemName: string;
    cert: string;
    shape: string;
    carats: string;
    colorClarity: string;
    price: string;
    date: string;
    location: string;
    courier: string;
    estDelivery: string;
    deliveryStatus: 'yet_to_receive' | 'received';
    isCancelled: boolean;
    resaleStatus: string;
    resalePrice: string | null;
    buybackPayoutPreview: string;
  }>;
}

interface PersistedMessage {
  id: string;
  sender: 'self' | 'counterparty';
  senderName: string;
  text: string;
  timestamp: string;
}

interface ShopkeeperChatModalProps {
  shopkeeper: ConnectedShopkeeperProfile | null;
  onClose: () => void;
  onRefreshParent: () => void;
}

export default function ShopkeeperChatModal({
  shopkeeper,
  onClose,
  onRefreshParent,
}: ShopkeeperChatModalProps) {
  const [activeTab, setActiveTab] = useState<'collection' | 'items' | 'chat'>('collection');
  const [threadId, setThreadId] = useState<string | null>(null);
  const [isDisputed, setIsDisputed] = useState(false);
  const [messages, setMessages] = useState<PersistedMessage[]>([]);
  const [loadingChat, setLoadingChat] = useState(false);
  const [sending, setSending] = useState(false);
  const [inputText, setInputText] = useState('');
  const [alertMsg, setAlertMsg] = useState<string | null>(null);
  const [resaleTargetItem, setResaleTargetItem] = useState<ResaleItemTarget | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [showSubModal, setShowSubModal] = useState(false);
  const [subModalReason, setSubModalReason] = useState<string | null>(null);
  const [deliveryPref, setDeliveryPref] = useState<'SWISS_FREEPORT_VAULT' | 'ARMORED_COURIER'>(
    'SWISS_FREEPORT_VAULT'
  );
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const prevMsgCountRef = useRef(0);

  const fetchThreadMessages = useCallback(async (tid: string, silent = false) => {
    if (!silent) setLoadingChat(true);
    try {
      const msgRes = await apiRequest<{
        thread: { isDisputed: boolean };
        messages: PersistedMessage[];
      }>(`/api/v1/chat/threads/${tid}/messages`);
      setIsDisputed(msgRes.data.thread.isDisputed);
      setMessages(msgRes.data.messages);
    } catch (err) {
      if (!silent) {
        setAlertMsg(err instanceof ApiClientError ? err.message : 'Unable to load concierge chat.');
      }
    } finally {
      if (!silent) setLoadingChat(false);
    }
  }, []);

  const loadOrCreateThread = useCallback(
    async (shopId: string, existingThreadId: string | null) => {
      setLoadingChat(true);
      try {
        let tid = existingThreadId;
        if (!tid) {
          const opened = await apiRequest<{ id: string }>('/api/v1/chat/threads', {
            method: 'POST',
            body: { type: 'CONCIERGE_B2C', shopkeeperOrgId: shopId },
          });
          tid = opened.data.id;
        }
        setThreadId(tid);
        await fetchThreadMessages(tid, false);
      } catch (err) {
        setAlertMsg(err instanceof ApiClientError ? err.message : 'Unable to load concierge chat.');
        setLoadingChat(false);
      }
    },
    [fetchThreadMessages]
  );

  // Open on Store Collection whenever available, or Purchased Items if collection is empty
  const shopkeeperId = shopkeeper?.id ?? null;
  const shopkeeperThreadId = shopkeeper?.chatThreadId ?? null;
  const hasCatalog = (shopkeeper?.catalogItems.length ?? 0) > 0;

  useEffect(() => {
    if (shopkeeperId) {
      setActiveTab(hasCatalog ? 'collection' : 'items');
      setAlertMsg(null);
      prevMsgCountRef.current = 0;
      void loadOrCreateThread(shopkeeperId, shopkeeperThreadId);
    }
  }, [shopkeeperId, shopkeeperThreadId, hasCatalog, loadOrCreateThread]);

  // Live B2C Chat auto-polling every 3s while chat tab is open
  useEffect(() => {
    if (!shopkeeperId || activeTab !== 'chat' || !threadId) return;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void fetchThreadMessages(threadId, true);
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [shopkeeperId, activeTab, threadId, fetchThreadMessages]);

  useEffect(() => {
    if (activeTab === 'chat' && messages.length !== prevMsgCountRef.current) {
      prevMsgCountRef.current = messages.length;
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, activeTab]);

  if (!shopkeeper) return null;

  const handleAcquireFromStore = async (listing: BoutiqueCatalogListing) => {
    setBusyOrderId(listing.id);
    setAlertMsg(null);
    try {
      const res = await apiRequest<{ orderNumber: string }>(
        `/api/v1/marketplace/listings/${listing.id}/acquire`,
        {
          method: 'POST',
          idempotencyKey: createIdempotencyKey(`store-acq-${listing.id}`),
          body: { deliveryPreference: deliveryPref },
        }
      );
      setAlertMsg(
        `✓ Order #${res.data.orderNumber} placed for "${listing.name}" (${listing.price})! Escrow locked and routed live to ${shopkeeper.name}.`
      );
      onRefreshParent();
      setActiveTab('items');
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 403 && /marketplace pass/i.test(err.message)) {
        setSubModalReason(err.message);
        setShowSubModal(true);
      } else {
        setAlertMsg(err instanceof ApiClientError ? err.message : 'Unable to complete acquisition.');
      }
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleSendMessage = async (textOverride?: string) => {
    const body = (textOverride ?? inputText).trim();
    if (!body || !threadId) return;
    setSending(true);
    try {
      const res = await apiRequest<PersistedMessage>(`/api/v1/chat/threads/${threadId}/messages`, {
        method: 'POST',
        body: { body },
      });
      setMessages((prev) => [...prev, res.data]);
      setInputText('');
    } catch (err) {
      setAlertMsg(err instanceof ApiClientError ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleEscalateDispute = async () => {
    if (!threadId) return;
    try {
      await apiRequest(`/api/v1/chat/threads/${threadId}/dispute`, { method: 'POST' });
      setIsDisputed(true);
      setAlertMsg(
        '✓ Dispute escalated. Master Admin Custodian now has audited read-only access to mediate.'
      );
    } catch (err) {
      setAlertMsg(err instanceof ApiClientError ? err.message : 'Failed to escalate dispute.');
    }
  };

  const handleCancelOrder = async (orderId: string, itemName: string) => {
    if (!confirm(`Cancel in-transit order for ${itemName} and refund full escrow?`)) return;
    setBusyOrderId(orderId);
    try {
      await apiRequest(`/api/v1/customer/orders/${orderId}/cancel`, {
        method: 'POST',
        idempotencyKey: createIdempotencyKey(`cancel-modal-${orderId}`),
      });
      setAlertMsg('✓ Order cancelled and full escrow refunded to your Swiss Cash Vault.');
      onRefreshParent();
    } catch (err) {
      setAlertMsg(err instanceof ApiClientError ? err.message : 'Cancellation failed.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const QUICK_PROMPTS = [
    'Request GIA Provenance Dossier',
    'Check armored courier transit ETA',
    'Inquire about bespoke Platinum setting',
    'Schedule Geneva Salon private viewing',
  ];

  return (
    <div className="shopkeeper-modal-overlay" onClick={onClose}>
      <div className="shopkeeper-modal-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="shopkeeper-modal-header">
          <div className="shopkeeper-brand-info">
            <div
              className="shopkeeper-modal-avatar"
              style={{
                background: 'rgba(212, 175, 55, 0.16)',
                border: '1px solid rgba(212, 175, 55, 0.4)',
                color: '#F5E6C4',
              }}
            >
              {shopkeeper.avatarLetter}
            </div>
            <div>
              <div className="modal-title-row">
                <h3 className="shopkeeper-modal-name">{shopkeeper.name}</h3>
                <span className="status-chip vault">{shopkeeper.badge}</span>
              </div>
              <p className="shopkeeper-modal-subtitle">
                {shopkeeper.location} • ★ {shopkeeper.rating.toFixed(2)} • Concierge:{' '}
                <strong>{shopkeeper.conciergeName}</strong>
              </p>
            </div>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-tab-switcher">
          <button
            type="button"
            onClick={() => setActiveTab('collection')}
            className={`modal-switch-btn ${activeTab === 'collection' ? 'active' : ''}`}
          >
            <span>✨ Store Collection</span>
            <span className="pill-counter">{shopkeeper.catalogItems.length} Live</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('items')}
            className={`modal-switch-btn ${activeTab === 'items' ? 'active' : ''}`}
          >
            <span>💎 Purchased Orders</span>
            <span className="pill-counter">{shopkeeper.items.length} Stones</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`modal-switch-btn ${activeTab === 'chat' ? 'active' : ''}`}
          >
            <span>💬 Live Concierge Chat</span>
            <span className="chat-online-badge">Live B2C</span>
          </button>
        </div>

        {alertMsg && (
          <div className="order-cancel-alert-banner">
            <span className="alert-icon">✦</span>
            <span className="alert-text">{alertMsg}</span>
            <button type="button" className="alert-dismiss-btn" onClick={() => setAlertMsg(null)}>
              ✕
            </button>
          </div>
        )}

        {/* TAB 1: BOUTIQUE'S LIVE APPROVED STORE COLLECTION */}
        {activeTab === 'collection' && (
          <div className="modal-items-container">
            <div className="items-header-bar" style={{ flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <span className="items-header-title">
                  {shopkeeper.name.toUpperCase()} — LIVE JEWELRY &amp; SOLITAIRE COLLECTION
                </span>
                <p className="items-header-sub">
                  Admin-approved pieces uploaded by this Maison. Select custody mode and acquire directly via escrow.
                </p>
              </div>
              <div className="custody-toggle-row">
                <div className="custody-segmented" role="group" aria-label="Select custody mode">
                  <button
                    type="button"
                    className={`custody-seg-btn ${deliveryPref === 'SWISS_FREEPORT_VAULT' ? 'active' : ''}`}
                    onClick={() => setDeliveryPref('SWISS_FREEPORT_VAULT')}
                  >
                    Swiss Freeport Vault
                  </button>
                  <button
                    type="button"
                    className={`custody-seg-btn ${deliveryPref === 'ARMORED_COURIER' ? 'active' : ''}`}
                    onClick={() => setDeliveryPref('ARMORED_COURIER')}
                  >
                    Armored Courier
                  </button>
                </div>
                <button
                  type="button"
                  className="modal-ask-concierge-btn"
                  onClick={() => setActiveTab('chat')}
                >
                  Ask Concierge →
                </button>
              </div>
            </div>

            <div className="purchased-items-list">
              {shopkeeper.catalogItems.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '36px 20px', color: 'rgba(255,255,255,0.65)', fontSize: '13px' }}>
                  No live pieces currently published in {shopkeeper.name}&apos;s catalog. New pieces uploaded by this Shopkeeper appear here automatically once approved by Admin.
                </div>
              ) : (
                shopkeeper.catalogItems.map((piece) => (
                  <div key={piece.id} className="purchased-item-card">
                    <div className="item-card-left">
                      <div className="item-shape-glyph">◆</div>
                      <div>
                        <h4 className="item-name">{piece.name}</h4>
                        <div className="item-spec-chips">
                          <span className="spec-chip">{piece.carats}</span>
                          <span className="spec-chip">{piece.shape}</span>
                          <span className="spec-chip">{piece.colorClarity}</span>
                          <span className="cert-pill">{piece.cert}</span>
                        </div>
                        <div className="item-meta-lines">
                          <span className="item-purchase-date">
                            {piece.referenceCode} • {piece.location} • {piece.symmetry}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="item-card-right">
                      <div className="item-price-block">
                        <span className="item-price-val">{piece.price}</span>
                        <span className="status-chip vault">Admin Verified</span>
                      </div>
                      <div className="item-action-btns">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={busyOrderId === piece.id}
                          onClick={() => void handleAcquireFromStore(piece)}
                        >
                          {busyOrderId === piece.id ? 'Locking Escrow...' : 'Place Order ➔'}
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 2: CUSTOMER'S PURCHASED ITEMS FROM THIS BOUTIQUE */}
        {activeTab === 'items' && (
          <div className="modal-items-container">
            <div className="items-header-bar">
              <div>
                <span className="items-header-title">
                  YOUR ACQUISITIONS FROM {shopkeeper.name.toUpperCase()}
                </span>
                <p className="items-header-sub">
                  Total Salon Spend: <strong style={{ color: '#ffffff' }}>{shopkeeper.totalSpent}</strong>{' '}
                  across {shopkeeper.items.length} orders
                </p>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setActiveTab('collection')}
              >
                Browse Store Collection →
              </button>
            </div>

            <div className="purchased-items-list">
              {shopkeeper.items.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '36px 20px', color: 'rgba(255,255,255,0.65)', fontSize: '13px' }}>
                  You haven&apos;t placed an order with {shopkeeper.name} yet. Switch to <strong>Store Collection</strong> to acquire a piece or open <strong>Live Concierge Chat</strong>.
                </div>
              ) : (
                shopkeeper.items.map((item) => {
                  const isYetToReceive = item.deliveryStatus === 'yet_to_receive' && !item.isCancelled;
                  return (
                    <div
                      key={item.id}
                      className={`purchased-item-card ${isYetToReceive ? 'in-transit-border' : ''} ${
                        item.isCancelled ? 'cancelled-card' : ''
                      }`}
                    >
                      <div className="item-card-left">
                        <div className="item-shape-glyph">◆</div>
                        <div>
                          <h4 className="item-name">{item.itemName}</h4>
                          <div className="item-spec-chips">
                            <span className="spec-chip">{item.carats}</span>
                            <span className="spec-chip">{item.shape}</span>
                            <span className="cert-pill">{item.cert}</span>
                          </div>
                          <div className="item-meta-lines">
                            <span className="item-purchase-date">
                              {item.orderNumber} • Acquired {item.date} • {item.location}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="item-card-right">
                        <div className="item-price-block">
                          <span className="item-price-val">{item.price}</span>
                          <span className={`status-chip ${item.isCancelled ? 'cancelled' : 'vault'}`}>
                            {item.isCancelled
                              ? 'Refunded'
                              : isYetToReceive
                              ? 'Armored Transit'
                              : item.resaleStatus === 'pending_approval'
                              ? 'Pending Admin Review'
                              : item.resaleStatus === 'listed_on_marketplace'
                              ? 'Live on Marketplace'
                              : item.resaleStatus === 'resold_to_shopkeeper'
                              ? 'Bought Back'
                              : 'In Vault'}
                          </span>
                        </div>
                        <div className="item-action-btns">
                          {isYetToReceive && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm btn-cancel-order"
                              disabled={busyOrderId === item.id}
                              onClick={() => void handleCancelOrder(item.id, item.itemName)}
                            >
                              ✕ Cancel
                            </button>
                          )}
                          {!isYetToReceive && !item.isCancelled && item.resaleStatus === 'in_vault' && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              style={{ padding: '6px 12px', fontSize: '10px' }}
                              onClick={() =>
                                setResaleTargetItem({
                                  id: item.id,
                                  orderNumber: item.orderNumber,
                                  assetId: item.assetId,
                                  itemName: item.itemName,
                                  shape: item.shape,
                                  carats: item.carats,
                                  cert: item.cert,
                                  price: item.price,
                                  buybackPayoutPreview: item.buybackPayoutPreview,
                                  shopkeeperName: shopkeeper.name,
                                  location: item.location,
                                  colorClarity: item.colorClarity,
                                })
                              }
                            >
                              Resell / Buyback ➔
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 3: LIVE TWO-WAY B2C CONCIERGE CHAT */}
        {activeTab === 'chat' && (
          <div className="modal-chat-container">
            <div className="chat-meta-bar">
              <div className="chat-concierge-status">
                <span className="pulse-dot-platinum" />
                <span>
                  Live B2C Concierge with <strong>{shopkeeper.name}</strong> (Syncs every 3s • Hidden from Traders &amp; Admin)
                </span>
              </div>
              {!isDisputed ? (
                <button
                  type="button"
                  onClick={() => void handleEscalateDispute()}
                  className="modal-escalate-btn"
                >
                  ⚑ Escalate Dispute to Admin
                </button>
              ) : (
                <span className="chat-encrypted-badge">⚑ Escalated to Admin Governance</span>
              )}
            </div>

            <div className="chat-quick-prompts">
              {QUICK_PROMPTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  className="quick-prompt-pill"
                  onClick={() => void handleSendMessage(p)}
                >
                  {p}
                </button>
              ))}
            </div>

            <div className="chat-messages-area">
              {loadingChat ? (
                <p style={{ textAlign: 'center', fontSize: '13px', color: 'rgba(255,255,255,0.6)' }}>
                  Loading encrypted conversation history...
                </p>
              ) : messages.length === 0 ? (
                <p style={{ textAlign: 'center', fontSize: '13px', color: 'rgba(255,255,255,0.6)' }}>
                  Start a live private concierge conversation with {shopkeeper.name}.
                </p>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`chat-bubble-row ${msg.sender === 'self' ? 'outgoing' : 'incoming'}`}
                  >
                    <div className="chat-bubble-content">
                      <span className="chat-bubble-meta">
                        {msg.senderName} • {msg.timestamp}
                      </span>
                      <p className="chat-bubble-text">{msg.text}</p>
                    </div>
                  </div>
                ))
              )}
              <div ref={messagesEndRef} />
            </div>

            <form
              className="chat-input-bar"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendMessage();
              }}
            >
              <input
                type="text"
                className="chat-text-input"
                placeholder={`Message ${shopkeeper.conciergeName}...`}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                disabled={sending || !threadId}
              />
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={sending || !threadId}
              >
                {sending ? 'Sending...' : 'Send ➔'}
              </button>
            </form>
          </div>
        )}
      </div>

      <SolitaireResaleModal
        item={resaleTargetItem}
        onClose={() => setResaleTargetItem(null)}
        onResaleComplete={(res) => {
          onRefreshParent();
          setAlertMsg(
            res.type === 'shopkeeper'
              ? `✓ 96% Buyback executed for ${res.payoutAmount} with ${shopkeeper.name}.`
              : `⏳ Peer resale submitted to Master Admin Curation Desk for ${res.payoutAmount} (Admin review required).`
          );
        }}
      />

      <MarketplaceSubscriptionModal
        open={showSubModal}
        reason={subModalReason}
        onClose={() => setShowSubModal(false)}
        onActivated={() => {
          setShowSubModal(false);
          setSubModalReason(null);
          setAlertMsg('✓ Lumière Marketplace Pass activated via Razorpay. You can now place your order.');
        }}
      />
    </div>
  );
}
