'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { MessageSquare, Package, RefreshCw, Send } from 'lucide-react';
import { apiRequest } from '@/lib/client/api';
import BespokeJewelryViewer from '@/components/bespoke/BespokeJewelryViewer';
import '@/components/bespoke/bespoke-atelier.css';

interface BespokeRequestRow {
  id: string;
  referenceCode: string;
  title: string;
  status: string;
  meshyTaskId: string | null;
  approvedImageBase64: string | null;
  thumbnailUrl: string | null;
  ringSize: string;
  ringDiameterMm: number;
  mainShape: string;
  mainSize: string;
  mainColor: string;
  sideShape: string;
  sideSize: string;
  sideColor: string;
  metalAlloy: string;
  customNote: string | null;
  estimatedMainCarats: number | null;
  estimatedGold14kG: number | null;
  estimatedGold18kG: number | null;
  quotePriceCents: string | null;
  quotePriceFormatted: string | null;
  estimatedLeadDays: number | null;
  shopkeeperNotes: string | null;
  submittedAt: string | null;
  createdAt: string;
  customer: { id: string; fullName: string; collectorAlias: string | null };
}

export default function ShopkeeperBespokeTab({
  onOpenCustomerChat,
}: {
  onOpenCustomerChat?: () => void;
}) {
  const [requests, setRequests] = useState<BespokeRequestRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [downloadingCad, setDownloadingCad] = useState<boolean>(false);

  const [statusVal, setStatusVal] = useState<string>('QUOTED');
  const [quoteUsd, setQuoteUsd] = useState<string>('');
  const [leadDays, setLeadDays] = useState<string>('10');
  const [notes, setNotes] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ requests: BespokeRequestRow[] }>('/api/v1/shopkeeper/bespoke-requests');
      const rows = res.data.requests ?? [];
      setRequests(rows);
      setSelectedId(prev => (prev && rows.some(r => r.id === prev) ? prev : rows[0]?.id ?? null));
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const active = requests.find(r => r.id === selectedId) ?? null;

  useEffect(() => {
    if (!active) return;
    setStatusVal(active.status === 'SUBMITTED_TO_BOUTIQUE' ? 'QUOTED' : active.status);
    setQuoteUsd(active.quotePriceCents ? String(Math.round(Number(active.quotePriceCents) / 100)) : '');
    setLeadDays(active.estimatedLeadDays ? String(active.estimatedLeadDays) : '10');
    setNotes(active.shopkeeperNotes ?? '');
    setFeedback(null);
  }, [active?.id]);

  const handleDownloadCadPack = async () => {
    if (!active || downloadingCad) return;
    setDownloadingCad(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/shopkeeper/bespoke-requests/${encodeURIComponent(active.id)}/cad-pack`);
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        throw new Error(d.error?.message || 'Failed to build CAD Pack.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${active.referenceCode}-CAD-Pack.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setFeedback({ type: 'ok', text: `Downloaded ${active.referenceCode}-CAD-Pack.zip (Rhino .3dm + .glb + Job Card + BOM).` });
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setDownloadingCad(false);
    }
  };

  const handleSaveUpdate = async () => {
    if (!active || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      const parsedQuote = quoteUsd.trim() ? Number(quoteUsd) : null;
      const parsedDays = leadDays.trim() ? Number(leadDays) : null;
      await apiRequest(`/api/v1/shopkeeper/bespoke-requests/${encodeURIComponent(active.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: statusVal,
          quotePriceUsd: parsedQuote && Number.isFinite(parsedQuote) ? parsedQuote : null,
          estimatedLeadDays: parsedDays && Number.isFinite(parsedDays) ? parsedDays : null,
          shopkeeperNotes: notes.trim() || null,
        }),
      });
      setFeedback({ type: 'ok', text: 'Quote & production stage sent to client.' });
      await loadRequests();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const glbUrl = active && active.meshyTaskId ? `/api/v1/bespoke/designs/${encodeURIComponent(active.id)}/model` : null;

  return (
    <div className="bespoke-root">
      <div className="bespoke-grid">
        <div className="bespoke-sidebar">
          <div className="bespoke-card">
            <div className="bespoke-card-header">
              <span className="bespoke-card-title">
                <Package size={15} color="#8C6D2E" />
                Incoming Bespoke 3D Requests ({requests.length})
              </span>
              <button type="button" className="bespoke-btn-secondary" onClick={() => void loadRequests()}>
                <RefreshCw size={13} />
                Refresh
              </button>
            </div>

            {loading ? (
              <p style={{ fontSize: 12.5, color: '#6B726E' }}>Loading client bespoke submissions…</p>
            ) : requests.length === 0 ? (
              <p style={{ fontSize: 12.5, color: '#6B726E', lineHeight: 1.5 }}>
                No bespoke 3D requests submitted to your boutique yet. When a client creates a 3D design in the
                Customer Atelier and selects your salon, it will appear here with a ready-to-download Rhino .3dm CAD Pack.
              </p>
            ) : (
              <div className="bespoke-list">
                {requests.map(req => (
                  <button
                    key={req.id}
                    type="button"
                    className={`bespoke-list-item ${req.id === selectedId ? 'selected' : ''}`}
                    onClick={() => setSelectedId(req.id)}
                  >
                    {req.approvedImageBase64 || req.thumbnailUrl ? (
                      <img
                        src={req.approvedImageBase64 || req.thumbnailUrl || ''}
                        alt={req.title}
                        className="bespoke-list-thumb"
                      />
                    ) : (
                      <div className="bespoke-list-thumb" />
                    )}
                    <div className="bespoke-list-meta">
                      <span className="bespoke-list-name">{req.title}</span>
                      <span className="bespoke-list-sub">
                        {req.customer.fullName} · {req.ringSize}
                      </span>
                    </div>
                    <span className="bespoke-status-badge">{req.status.replace(/_/g, ' ')}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {active && (
            <>
              <div className="bespoke-card">
                <div className="bespoke-card-header">
                  <span className="bespoke-card-title">Client Specification &amp; Reference</span>
                  <span className="bespoke-status-badge">{active.referenceCode}</span>
                </div>

                {active.approvedImageBase64 && (
                  <img
                    src={active.approvedImageBase64}
                    alt="Approved client 2D design"
                    className="bespoke-preview-img"
                  />
                )}

                <div className="bespoke-estimates">
                  <div className="bespoke-est-item">
                    <span className="bespoke-est-label">Ring Size / Bore</span>
                    <span className="bespoke-est-val">{active.ringSize}</span>
                  </div>
                  <div className="bespoke-est-item">
                    <span className="bespoke-est-label">Metal Alloy</span>
                    <span className="bespoke-est-val">{active.metalAlloy}</span>
                  </div>
                  <div className="bespoke-est-item">
                    <span className="bespoke-est-label">Center Stone</span>
                    <span className="bespoke-est-val">{active.mainShape} · {active.mainColor}</span>
                  </div>
                  <div className="bespoke-est-item">
                    <span className="bespoke-est-label">Side Pavé</span>
                    <span className="bespoke-est-val">{active.sideShape} · {active.sideColor}</span>
                  </div>
                  <div className="bespoke-est-item">
                    <span className="bespoke-est-label">Est. Main Carat</span>
                    <span className="bespoke-est-val">
                      {active.estimatedMainCarats ? `${active.estimatedMainCarats} ct` : 'Per reference'}
                    </span>
                  </div>
                  <div className="bespoke-est-item">
                    <span className="bespoke-est-label">Est. Gold Weight</span>
                    <span className="bespoke-est-val">
                      14K {active.estimatedGold14kG ?? '—'}g · 18K {active.estimatedGold18kG ?? '—'}g
                    </span>
                  </div>
                </div>

                {active.customNote && (
                  <p style={{ fontSize: 12, color: '#4B5563', background: '#FAF7F2', padding: '8px 10px', borderRadius: 8 }}>
                    <strong>Client Note:</strong> {active.customNote}
                  </p>
                )}

                <button
                  type="button"
                  className="bespoke-btn-gold"
                  disabled={downloadingCad || !glbUrl}
                  onClick={handleDownloadCadPack}
                >
                  <Package size={15} />
                  {downloadingCad ? 'Building Rhino .3dm CAD Pack…' : 'Download CAD Designer Pack (.ZIP)'}
                </button>
              </div>

              <div className="bespoke-card">
                <div className="bespoke-card-header">
                  <span className="bespoke-card-title">Send Quote &amp; Manufacturing Stage</span>
                </div>

                <div className="bespoke-grid-2">
                  <label className="bespoke-field">
                    <span>Stage</span>
                    <select className="bespoke-select" value={statusVal} onChange={e => setStatusVal(e.target.value)}>
                      <option value="SUBMITTED_TO_BOUTIQUE">Submitted</option>
                      <option value="QUOTED">Quoted</option>
                      <option value="IN_CAD_PRODUCTION">In CAD / Casting</option>
                      <option value="COMPLETED">Completed</option>
                      <option value="CANCELLED">Cancelled</option>
                    </select>
                  </label>

                  <label className="bespoke-field">
                    <span>Quote (USD)</span>
                    <input
                      type="number"
                      className="bespoke-input"
                      placeholder="e.g. 4200"
                      value={quoteUsd}
                      onChange={e => setQuoteUsd(e.target.value)}
                    />
                  </label>
                </div>

                <label className="bespoke-field">
                  <span>Estimated Lead Time (Days)</span>
                  <input
                    type="number"
                    className="bespoke-input"
                    placeholder="e.g. 10"
                    value={leadDays}
                    onChange={e => setLeadDays(e.target.value)}
                  />
                </label>

                <label className="bespoke-field">
                  <span>CAD / Goldsmith Notes for Client</span>
                  <textarea
                    className="bespoke-textarea"
                    placeholder="Share stone availability, exact gram weight, or delivery notes…"
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                  />
                </label>

                {feedback && (
                  <div className={feedback.type === 'ok' ? 'bespoke-success' : 'bespoke-error'}>
                    {feedback.text}
                  </div>
                )}

                <div className="bespoke-grid-2">
                  <button
                    type="button"
                    className="bespoke-btn-primary"
                    disabled={saving}
                    onClick={handleSaveUpdate}
                  >
                    <Send size={14} />
                    {saving ? 'Saving…' : 'Send Update'}
                  </button>

                  {onOpenCustomerChat && (
                    <button type="button" className="bespoke-btn-secondary" onClick={onOpenCustomerChat}>
                      <MessageSquare size={14} />
                      Open Client Chat
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        <BespokeJewelryViewer
          glbUrl={glbUrl}
          title={active ? active.title : 'Bespoke 3D Inspection'}
          referenceCode={active?.referenceCode}
          ringDiameterMm={active?.ringDiameterMm ?? 17.35}
          showGlbDownload={true}
          onDownloadCadZip={active ? handleDownloadCadPack : undefined}
          downloadingCad={downloadingCad}
          emptyHint="Select an incoming client bespoke request on the left to inspect the 3D model and download the millimeter-calibrated Rhino .3dm CAD Pack."
        />
      </div>
    </div>
  );
}
