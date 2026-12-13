'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest, ApiClientError } from '@/lib/client/api';

interface ChatThreadSummary {
  id: string;
  type: 'CONCIERGE_B2C' | 'OTC_B2B';
  isDisputed: boolean;
  shopkeeperOrg: { id: string; name: string };
  customer: { id: string; name: string } | null;
  traderOrg: { id: string; name: string } | null;
  lastMessage: { id: string; body: string; timestamp: string } | null;
}

interface ChatMsg {
  id: string;
  sender: 'self' | 'counterparty';
  senderName: string;
  senderRole: string;
  text: string;
  timestamp: string;
}

interface RoleChatInboxProps {
  threadType: 'CONCIERGE_B2C' | 'OTC_B2B' | 'DISPUTED_ALL';
  title: string;
  subtitle: string;
  readOnly?: boolean;
  /** Optional quick-open partners so Shopkeeper/Trader can start a new OTC thread */
  quickPartners?: Array<{ id: string; name: string; role: 'TRADER' | 'SHOPKEEPER' }>;
}

export default function RoleChatInbox({
  threadType,
  title,
  subtitle,
  readOnly = false,
  quickPartners = [],
}: RoleChatInboxProps) {
  const [threads, setThreads] = useState<ChatThreadSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [isDisputed, setIsDisputed] = useState(false);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadThreads = useCallback(async () => {
    try {
      const res = await apiRequest<ChatThreadSummary[]>('/api/v1/chat/threads');
      const filtered =
        threadType === 'DISPUTED_ALL'
          ? res.data.filter((t) => t.isDisputed)
          : res.data.filter((t) => t.type === threadType);
      setThreads(filtered);
      if (filtered.length > 0 && !selectedId) {
        setSelectedId(filtered[0].id);
      }
    } catch (err) {
      setNotice(err instanceof ApiClientError ? err.message : 'Unable to load conversations.');
    } finally {
      setLoading(false);
    }
  }, [threadType, selectedId]);

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  const loadMessages = useCallback(async (tid: string) => {
    try {
      const res = await apiRequest<{
        thread: { isDisputed: boolean };
        messages: ChatMsg[];
      }>(`/api/v1/chat/threads/${tid}/messages`);
      setMessages(res.data.messages);
      setIsDisputed(res.data.thread.isDisputed);
    } catch (err) {
      setNotice(err instanceof ApiClientError ? err.message : 'Unable to load thread messages.');
    }
  }, []);

  useEffect(() => {
    if (selectedId) {
      void loadMessages(selectedId);
    }
  }, [selectedId, loadMessages]);

  // Live auto-polling every 3s for incoming B2C/B2B messages & new threads
  useEffect(() => {
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void loadThreads();
        if (selectedId) {
          void loadMessages(selectedId);
        }
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [loadThreads, loadMessages, selectedId]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !draft.trim() || readOnly) return;
    setSending(true);
    setNotice(null);
    try {
      const res = await apiRequest<ChatMsg>(`/api/v1/chat/threads/${selectedId}/messages`, {
        method: 'POST',
        body: { body: draft.trim() },
      });
      setMessages((prev) => [...prev, res.data]);
      setDraft('');
      await loadThreads();
    } catch (err) {
      setNotice(err instanceof ApiClientError ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleStartOtcThread = async (partner: { id: string; role: 'TRADER' | 'SHOPKEEPER' }) => {
    setNotice(null);
    try {
      const payload =
        partner.role === 'TRADER'
          ? { type: 'OTC_B2B', traderOrgId: partner.id }
          : { type: 'OTC_B2B', shopkeeperOrgId: partner.id };
      const res = await apiRequest<{ id: string }>('/api/v1/chat/threads', {
        method: 'POST',
        body: payload,
      });
      await loadThreads();
      setSelectedId(res.data.id);
    } catch (err) {
      setNotice(err instanceof ApiClientError ? err.message : 'Unable to open OTC channel.');
    }
  };

  const handleEscalate = async () => {
    if (!selectedId || readOnly) return;
    try {
      await apiRequest(`/api/v1/chat/threads/${selectedId}/dispute`, { method: 'POST' });
      setIsDisputed(true);
      setNotice('✓ Thread escalated to Master Admin Governance (read-only audit enabled).');
      await loadThreads();
    } catch (err) {
      setNotice(err instanceof ApiClientError ? err.message : 'Escalation failed.');
    }
  };

  const getThreadLabel = (t: ChatThreadSummary) => {
    if (threadType === 'DISPUTED_ALL') {
      const partyB = t.type === 'CONCIERGE_B2C' ? t.customer?.name : t.traderOrg?.name;
      return `${t.shopkeeperOrg.name} ↔ ${partyB ?? 'Counterparty'} (${t.type})`;
    }
    if (t.type === 'CONCIERGE_B2C') {
      return t.customer?.name ?? t.shopkeeperOrg.name;
    }
    return t.traderOrg ? `${t.traderOrg.name} ↔ ${t.shopkeeperOrg.name}` : t.shopkeeperOrg.name;
  };

  return (
    <div className="lumiere-section-card">
      <div className="lumiere-section-card-header">
        <div>
          <h2 className="lumiere-section-title">{title}</h2>
          <p className="lumiere-section-subtitle">{subtitle}</p>
        </div>
        {quickPartners.length > 0 && (
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {quickPartners.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => void handleStartOtcThread(p)}
                className="lumiere-btn-secondary sm"
              >
                💬 Chat {p.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {notice && (
        <div className="lumiere-inline-notice">
          {notice}
        </div>
      )}

      {loading ? (
        <p className="lumiere-empty-cell">Loading isolated conversations...</p>
      ) : threads.length === 0 ? (
        <p className="lumiere-empty-cell">
          {threadType === 'DISPUTED_ALL'
            ? 'No escalated dispute threads. Private B2C and B2B chats remain strictly confidential unless escalated.'
            : 'No active conversation threads yet.'}
        </p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(210px, 260px) 1fr', gap: '16px' }}>
          {/* Thread List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderRight: '1px solid #ECE7DD', paddingRight: '12px' }}>
            {threads.map((t) => {
              const active = t.id === selectedId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  style={{
                    textAlign: 'left',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: active ? '1px solid #1E4D3E' : '1px solid #E4DED2',
                    background: active ? '#EEF5F1' : '#FAF8F5',
                    cursor: 'pointer',
                  }}
                >
                  <strong style={{ display: 'block', fontSize: '12px', color: '#0B1B17' }}>
                    {getThreadLabel(t)}
                  </strong>
                  {t.isDisputed && (
                    <span style={{ fontSize: '10px', color: '#B45309', fontWeight: 600 }}>⚑ Disputed</span>
                  )}
                  <span style={{ display: 'block', fontSize: '11px', color: '#6B7280', marginTop: '3px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {t.lastMessage?.body ?? 'Open conversation'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Message Thread */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '11px', color: '#6B7280' }}>
                {readOnly
                  ? '⚑ Audited Read-Only Admin Inspection (Logged to AuditLog)'
                  : isDisputed
                  ? '⚑ Escalated to Admin Governance'
                  : '🔒 Strictly Participant-Isolated Channel'}
              </span>
              {!readOnly && !isDisputed && selectedId && (
                <button
                  type="button"
                  onClick={() => void handleEscalate()}
                  className="lumiere-btn-warning"
                >
                  ⚑ Escalate Dispute
                </button>
              )}
            </div>

            <div style={{ minHeight: '280px', maxHeight: '380px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px', padding: '14px', borderRadius: '10px', background: '#FAF8F5', border: '1px solid #E4DED2' }}>
              {messages.length === 0 ? (
                <p className="lumiere-empty-cell">No messages yet.</p>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    style={{
                      alignSelf: m.sender === 'self' ? 'flex-end' : 'flex-start',
                      maxWidth: '80%',
                      padding: '10px 14px',
                      borderRadius: '12px',
                      background: m.sender === 'self' ? '#11231E' : '#FFFFFF',
                      color: m.sender === 'self' ? '#FFFFFF' : '#111A16',
                      border: m.sender === 'self' ? 'none' : '1px solid #E4DED2',
                    }}
                  >
                    <span style={{ display: 'block', fontSize: '11px', opacity: 0.78, marginBottom: '4px' }}>
                      {m.senderName} ({m.senderRole}) • {m.timestamp}
                    </span>
                    <span style={{ fontSize: '14px', lineHeight: 1.5 }}>{m.text}</span>
                  </div>
                ))
              )}
            </div>

            {!readOnly && selectedId && (
              <form onSubmit={(e) => void handleSend(e)} style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a persisted reply..."
                  className="lumiere-form-input"
                  style={{ flex: 1 }}
                  disabled={sending}
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="lumiere-btn-primary"
                >
                  {sending ? 'Sending...' : 'Send ➔'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
