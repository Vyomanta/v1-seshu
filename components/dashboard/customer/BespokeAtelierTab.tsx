'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, History, Link2, Loader2, Send, Sparkles, Store, Upload, Wand2 } from 'lucide-react';
import { apiRequest } from '@/lib/client/api';
import BespokeJewelryViewer from '@/components/bespoke/BespokeJewelryViewer';
import GemMetalBomTable from '@/components/bespoke/GemMetalBomTable';
import {
  buildPre3DEstimatedBom,
  type GemBomHints,
  type JewelryGemMetalBom,
} from '@/lib/bespoke/gem-bom';
import {
  RING_SIZE_DIAMETER_MM,
  STONE_SIZE_MM,
  estimateMainDiamondCarat,
  estimateMetalWeightsGrams,
} from '@/lib/bespoke/jewelry-estimates';
import '@/components/bespoke/bespoke-atelier.css';

interface BoutiqueOption {
  id: string;
  name: string;
  location: string;
}

interface SavedBespokeDesign {
  id: string;
  referenceCode: string;
  title: string;
  status: string;
  meshyTaskId: string | null;
  approvedImageBase64: string | null;
  thumbnailUrl: string | null;
  ringSize: string;
  ringDiameterMm: number;
  metalAlloy: string;
  quotePriceFormatted: string | null;
  estimatedLeadDays: number | null;
  shopkeeperNotes: string | null;
  boutique: { id: string; name: string; location: string } | null;
  createdAt: string;
}

interface VersionItem {
  key: string;
  label: string;
  dataUrl: string;
}

const MAIN_SHAPES = [
  'Keep Original',
  'Round',
  'Heart',
  'Princess (Square)',
  'Oval',
  'Pear',
  'Emerald',
  'Marquise',
  'Cushion',
];

const SIDE_SHAPES = [
  'Keep Original',
  'Round',
  'Princess (Square)',
  'Oval',
  'Marquise',
  'Baguette',
  'Heart',
];

const GEM_COLORS = [
  'Keep Original',
  'Pure White Diamond',
  'Fancy Pink Diamond',
  'Emerald Green',
  'Ruby Red',
  'Royal Blue Sapphire',
  'Canary Yellow Diamond',
];

const SIDE_SIZES = ['Keep Original', 'Fine (1.2 mm)', 'Medium (1.8 mm)', 'Bold (2.4 mm)'];

const METALS = [
  'Keep Original',
  '14K Yellow Gold',
  '18K Yellow Gold',
  '18K White Gold',
  '18K Rose Gold',
  '22K Yellow Gold',
  'Platinum 950',
];

async function dataUrlToFile(dataUrl: string, filename: string): Promise<File> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], filename, { type: blob.type || 'image/png' });
}

export default function BespokeAtelierTab({
  onOpenBoutiques,
}: {
  onOpenBoutiques?: () => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [origFile, setOrigFile] = useState<File | null>(null);
  const [versions, setVersions] = useState<VersionItem[]>([]);
  const [selectedVersionIdx, setSelectedVersionIdx] = useState<number>(0);

  const [mainShape, setMainShape] = useState<string>('Keep Original');
  const [mainSize, setMainSize] = useState<string>('Keep Original');
  const [mainColor, setMainColor] = useState<string>('Keep Original');
  const [sideShape, setSideShape] = useState<string>('Keep Original');
  const [sideSize, setSideSize] = useState<string>('Keep Original');
  const [sideColor, setSideColor] = useState<string>('Keep Original');
  const [metal, setMetal] = useState<string>('Keep Original');
  const [ringSize, setRingSize] = useState<string>('US 7 (17.3 mm)');
  const [customNote, setCustomNote] = useState<string>('');

  // 2D Engine: Instant Gemini Cloud (no GPU/OOM!) OR Colab GPU (FLUX)
  const [engine2D, setEngine2D] = useState<'gemini' | 'flux'>('gemini');
  const [geminiApiKey, setGeminiApiKey] = useState<string>('');

  // Dynamic Colab FLUX URL connection (no Vercel redeploy needed!)
  const [colabUrl, setColabUrl] = useState<string>('');
  const [colabStatus, setColabStatus] = useState<'idle' | 'checking' | 'connected' | 'error'>('idle');
  const [colabModel, setColabModel] = useState<string>('');
  const [colabErr, setColabErr] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('lumiere_colab_flux_url');
      if (saved) setColabUrl(saved);
      const savedKey = window.localStorage.getItem('lumiere_gemini_api_key');
      if (savedKey) setGeminiApiKey(savedKey);
      const savedEngine = window.localStorage.getItem('lumiere_2d_engine');
      if (savedEngine === 'flux' || savedEngine === 'gemini') setEngine2D(savedEngine);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const handleConnectColab = async () => {
    const trimmed = colabUrl.trim();
    if (!trimmed) return;
    setColabStatus('checking');
    setColabErr(null);
    try {
      const res = await apiRequest<{ connected: boolean; url?: string; model?: string; error?: string }>(
        '/api/v1/bespoke/flux-health',
        {
          method: 'POST',
          body: { url: trimmed },
        }
      );
      if (res.data.connected) {
        const cleanUrl = res.data.url ?? trimmed;
        setColabUrl(cleanUrl);
        setColabModel(res.data.model ?? 'FLUX.1-Kontext');
        setColabStatus('connected');
        try {
          window.localStorage.setItem('lumiere_colab_flux_url', cleanUrl);
        } catch {
          // Ignore
        }
      } else {
        setColabStatus('error');
        setColabErr(res.data.error || 'Could not reach Colab GPU tunnel.');
      }
    } catch (err) {
      setColabStatus('error');
      setColabErr((err as Error).message);
    }
  };

  const [editing2D, setEditing2D] = useState<boolean>(false);
  const [generating3D, setGenerating3D] = useState<boolean>(false);
  const [loadingLabel, setLoadingLabel] = useState<string | null>(null);
  const [progressPct, setProgressPct] = useState<number | null>(null);

  const [savedDesigns, setSavedDesigns] = useState<SavedBespokeDesign[]>([]);
  const [activeDesign, setActiveDesign] = useState<SavedBespokeDesign | null>(null);
  const [glbUrl, setGlbUrl] = useState<string | null>(null);
  const [metalVolCm3, setMetalVolCm3] = useState<number>(0.34);
  const [measuredBom, setMeasuredBom] = useState<JewelryGemMetalBom | null>(null);

  const [boutiques, setBoutiques] = useState<BoutiqueOption[]>([]);
  const [selectedBoutiqueId, setSelectedBoutiqueId] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const activePreviewUrl = versions[selectedVersionIdx]?.dataUrl ?? null;

  const bomHints = useMemo<GemBomHints>(
    () => ({
      mainShape,
      mainSize,
      mainColor,
      sideShape,
      sideSize,
      sideColor,
      metal,
    }),
    [mainShape, mainSize, mainColor, sideShape, sideSize, sideColor, metal],
  );

  const displayedBom = useMemo<JewelryGemMetalBom>(() => {
    if (measuredBom) return measuredBom;
    return buildPre3DEstimatedBom(bomHints, metalVolCm3);
  }, [measuredBom, bomHints, metalVolCm3]);

  // Instant Gemini Vision stone detection whenever a photo is uploaded or 2D-edited
  useEffect(() => {
    if (!activePreviewUrl || !activePreviewUrl.startsWith('data:image/')) return;
    let cancelled = false;
    const outerSpan = Math.round((RING_SIZE_DIAMETER_MM[ringSize] ?? 17.35) * 1.28 * 10) / 10;

    void apiRequest<{ visionBom: JewelryGemMetalBom | null }>('/api/v1/bespoke/analyze-stones', {
      method: 'POST',
      body: {
        imageDataUrl: activePreviewUrl,
        overallDimensionsMm: {
          widthMm: outerSpan,
          heightMm: outerSpan,
          depthMm: Math.round(outerSpan * 0.35 * 10) / 10,
          maxSpanMm: outerSpan,
        },
        metalVolumeCm3: metalVolCm3,
        geminiApiKey: geminiApiKey.trim() || undefined,
      },
    })
      .then(res => {
        if (!cancelled && res.data?.visionBom) {
          setMeasuredBom(res.data.visionBom);
        }
      })
      .catch(() => {
        // Keep current estimate / 3D BOM silently
      });

    return () => {
      cancelled = true;
    };
  }, [activePreviewUrl, ringSize, geminiApiKey, metalVolCm3]);

  const handle3DBomComputed = useCallback(
    (bom3D: JewelryGemMetalBom) => {
      setMeasuredBom(bom3D);
      const refImage = activeDesign?.approvedImageBase64 || activePreviewUrl;
      if (!refImage || !refImage.startsWith('data:image/')) return;

      void apiRequest<{ visionBom: JewelryGemMetalBom | null }>('/api/v1/bespoke/analyze-stones', {
        method: 'POST',
        body: {
          imageDataUrl: refImage,
          overallDimensionsMm: bom3D.overallDimensionsMm,
          metalVolumeCm3: bom3D.metalVolumeCm3,
          geminiApiKey: geminiApiKey.trim() || undefined,
        },
      })
        .then(res => {
          if (res.data?.visionBom) {
            setMeasuredBom(res.data.visionBom);
          }
        })
        .catch(() => {
          // Keep 3D crown-peak calibrated BOM silently
        });
    },
    [activeDesign?.approvedImageBase64, activePreviewUrl, geminiApiKey],
  );

  // Keep reference to estimators for saved-design metadata compatibility
  void estimateMainDiamondCarat;
  void estimateMetalWeightsGrams;

  const loadAtelierData = useCallback(async () => {
    try {
      const [designsRes, boutiquesRes] = await Promise.all([
        apiRequest<{ designs: SavedBespokeDesign[] }>('/api/v1/bespoke/designs'),
        apiRequest<BoutiqueOption[]>('/api/v1/customer/shopkeepers'),
      ]);
      const rows = designsRes.data.designs ?? [];
      setSavedDesigns(rows);
      const bList = Array.isArray(boutiquesRes.data) ? boutiquesRes.data : [];
      setBoutiques(bList);
      setSelectedBoutiqueId(prev => prev || bList[0]?.id || '');
    } catch {
      // Handled by dashboard auth guard
    }
  }, []);

  useEffect(() => {
    void loadAtelierData();
  }, [loadAtelierData]);

  const handleSelectFile = (selected: File | null) => {
    setError(null);
    setSuccessMsg(null);
    if (!selected) return;
    setOrigFile(selected);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      setVersions([{ key: 'original', label: 'Original', dataUrl }]);
      setSelectedVersionIdx(0);
    };
    reader.readAsDataURL(selected);
  };

  const hasAny2DInput =
    Boolean(origFile) ||
    Boolean(customNote.trim()) ||
    [mainShape, mainSize, mainColor, sideShape, sideSize, sideColor, metal].some(
      v => v !== 'Keep Original'
    );

  const handleClearPhoto = () => {
    setOrigFile(null);
    setVersions([]);
    setSelectedVersionIdx(0);
    setMeasuredBom(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handlePreview2D = async () => {
    if (!hasAny2DInput || editing2D) return;
    setError(null);
    setSuccessMsg(null);

    const comboKey = JSON.stringify({
      hasOrig: Boolean(origFile),
      mainShape, mainSize, mainColor, sideShape, sideSize, sideColor, metal, customNote: customNote.trim(),
    });
    const cachedIdx = versions.findIndex(v => v.key === comboKey);
    if (cachedIdx !== -1) {
      setSelectedVersionIdx(cachedIdx);
      return;
    }

    setEditing2D(true);
    try {
      const form = new FormData();
      if (origFile) {
        form.append('image', origFile);
      }
      form.append('mainShape', mainShape);
      form.append('mainSize', mainSize);
      form.append('mainColor', mainColor);
      form.append('sideShape', sideShape);
      form.append('sideSize', sideSize);
      form.append('sideColor', sideColor);
      form.append('metal', metal);
      form.append('customNote', customNote);
      form.append('engine', engine2D);
      if (engine2D === 'gemini' && geminiApiKey.trim()) {
        form.append('geminiApiKey', geminiApiKey.trim());
      }
      if (engine2D === 'flux' && colabUrl.trim()) {
        form.append('fluxUrl', colabUrl.trim());
      }

      const res = await fetch('/api/v1/bespoke/customize-2d', { method: 'POST', body: form });
      const payload = (await res.json()) as {
        data?: { imageDataUrl?: string };
        error?: { message?: string } | string;
      };
      if (!res.ok || !payload.data?.imageDataUrl) {
        const msg =
          typeof payload.error === 'string'
            ? payload.error
            : payload.error?.message || '2D customization failed.';
        throw new Error(msg);
      }

      const labelParts: string[] = [];
      if (mainShape !== 'Keep Original') labelParts.push(mainShape.split(' ')[0]!);
      if (sideShape !== 'Keep Original') labelParts.push(`Side ${sideShape.split(' ')[0]!}`);
      if (mainColor !== 'Keep Original') labelParts.push(mainColor.split(' ')[0]!);
      if (metal !== 'Keep Original') labelParts.push(metal.split(' ')[0]!);
      const label = labelParts.slice(0, 2).join(' · ') || `Edit ${versions.length}`;

      setVersions(prev => {
        const next = [...prev, { key: comboKey, label, dataUrl: payload.data!.imageDataUrl! }];
        setSelectedVersionIdx(next.length - 1);
        return next;
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEditing2D(false);
    }
  };

  const handleGenerate3D = async () => {
    if (!activePreviewUrl || generating3D) return;
    setError(null);
    setSuccessMsg(null);
    setGenerating3D(true);
    setGlbUrl(null);
    setProgressPct(4);
    setLoadingLabel('Starting 3D generation…');

    try {
      const targetFile =
        selectedVersionIdx === 0 && origFile
          ? origFile
          : await dataUrlToFile(activePreviewUrl, 'bespoke-jewelry.png');

      const form = new FormData();
      form.append('image', targetFile);
      form.append('mainShape', mainShape);
      form.append('mainSize', mainSize);
      form.append('mainColor', mainColor);
      form.append('sideShape', sideShape);
      form.append('sideSize', sideSize);
      form.append('sideColor', sideColor);
      form.append('metal', metal);
      form.append('ringSize', ringSize);
      form.append('customNote', customNote);

      const res = await fetch('/api/v1/bespoke/designs', { method: 'POST', body: form });
      const created = (await res.json()) as {
        data?: { design?: SavedBespokeDesign };
        error?: { message?: string };
      };
      if (!res.ok || !created.data?.design) {
        throw new Error(created.error?.message || 'Unable to start 3D generation.');
      }

      const design = created.data.design;
      setActiveDesign(design);

      for (let attempt = 0; attempt < 120; attempt++) {
        await new Promise(r => setTimeout(r, 3000));
        const pollRes = await apiRequest<{
          design: SavedBespokeDesign;
          meshyStatus: string;
          progress: number;
          errorMessage?: string | null;
        }>(`/api/v1/bespoke/designs/${encodeURIComponent(design.id)}/status`);

        const { meshyStatus, progress, errorMessage } = pollRes.data;
        setProgressPct(progress);
        setLoadingLabel(`Generating 3D model: ${progress}%…`);

        if (meshyStatus === 'SUCCEEDED') {
          setActiveDesign(pollRes.data.design);
          setGlbUrl(`/api/v1/bespoke/designs/${encodeURIComponent(design.id)}/model`);
          setLoadingLabel(null);
          setProgressPct(null);
          setGenerating3D(false);
          void loadAtelierData();
          return;
        }
        if (meshyStatus === 'FAILED' || meshyStatus === 'EXPIRED') {
          throw new Error(errorMessage || `3D generation ${meshyStatus.toLowerCase()}.`);
        }
      }

      throw new Error('3D generation timed out. Check Saved Designs in a moment.');
    } catch (err) {
      setGenerating3D(false);
      setLoadingLabel(null);
      setProgressPct(null);
      setError((err as Error).message);
    }
  };

  const handleOpenSavedDesign = (d: SavedBespokeDesign) => {
    setError(null);
    setSuccessMsg(null);
    setGenerating3D(false);
    setLoadingLabel(null);
    setProgressPct(null);
    setActiveDesign(d);
    setGlbUrl(`/api/v1/bespoke/designs/${encodeURIComponent(d.id)}/model`);
  };

  const handleSubmitToBoutique = async () => {
    if (!activeDesign || !selectedBoutiqueId || submitting) return;
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ design: SavedBespokeDesign }>(
        `/api/v1/bespoke/designs/${encodeURIComponent(activeDesign.id)}/submit`,
        {
          method: 'POST',
          body: JSON.stringify({ shopkeeperOrgId: selectedBoutiqueId }),
        },
      );
      setActiveDesign(res.data.design);
      setSuccessMsg(
        `Submitted ${res.data.design.referenceCode} to ${res.data.design.boutique?.name ?? 'Boutique'}! ` +
          `Their CAD designer can now inspect your 3D model and download the Rhino .3dm CAD Pack.`,
      );
      await loadAtelierData();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bespoke-root">
      <div className="bespoke-grid">
        <div className="bespoke-sidebar">
          <div className="bespoke-card">
            <div className="bespoke-card-header">
              <span className="bespoke-card-title">
                <span className="bespoke-step-num">1</span>
                Upload &amp; Preview Photo
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {versions.length > 0 && (
                  <span className="bespoke-status-badge">{versions[selectedVersionIdx]?.label}</span>
                )}
                {(origFile || versions.length > 0) && (
                  <button
                    type="button"
                    onClick={handleClearPhoto}
                    style={{
                      fontSize: 10.5,
                      fontWeight: 600,
                      color: '#6B726E',
                      background: 'transparent',
                      border: '1px solid #DDD5C7',
                      borderRadius: 999,
                      padding: '2px 8px',
                      cursor: 'pointer',
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div
              className="bespoke-dropzone"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={e => e.preventDefault()}
              onDrop={e => {
                e.preventDefault();
                handleSelectFile(e.dataTransfer.files?.[0] ?? null);
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={e => handleSelectFile(e.target.files?.[0] ?? null)}
              />
              {activePreviewUrl ? (
                <img src={activePreviewUrl} alt="Jewelry preview" className="bespoke-preview-img" />
              ) : (
                <>
                  <Upload size={22} color="#8C6D2E" />
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#0B1B17' }}>
                    Click or drop jewelry photo (optional)
                  </span>
                  <span style={{ fontSize: 11.5, color: '#6B726E', textAlign: 'center' }}>
                    Upload a photo to edit, or skip and describe jewelry below for Prompt-Only 2D
                  </span>
                </>
              )}
            </div>

            {versions.length > 1 && (
              <div className="bespoke-version-strip">
                {versions.map((v, idx) => (
                  <button
                    key={v.key}
                    type="button"
                    className={`bespoke-version-chip ${idx === selectedVersionIdx ? 'active' : ''}`}
                    onClick={() => setSelectedVersionIdx(idx)}
                  >
                    <img src={v.dataUrl} alt={v.label} />
                    <span>{v.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="bespoke-card">
            <div className="bespoke-card-header">
              <span className="bespoke-card-title">
                <span className="bespoke-step-num">2</span>
                Customize Design
              </span>
              {engine2D === 'gemini' ? (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: 11,
                    fontWeight: 700,
                    color: '#065F46',
                    background: '#ECFDF5',
                    border: '1px solid #A7F3D0',
                    padding: '3px 9px',
                    borderRadius: 999,
                  }}
                >
                  <CheckCircle2 size={13} color="#059669" />
                  Gemini Cloud
                </span>
              ) : (
                colabStatus === 'connected' && (
                  <span
                    title={colabModel}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 11,
                      fontWeight: 700,
                      color: '#065F46',
                      background: '#ECFDF5',
                      border: '1px solid #A7F3D0',
                      padding: '3px 9px',
                      borderRadius: 999,
                    }}
                  >
                    <CheckCircle2 size={13} color="#059669" />
                    Connected
                  </span>
                )
              )}
            </div>

            <div className="bespoke-section-group">
              <span className="bespoke-section-label">2D Studio Engine</span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 8 }}>
                <button
                  type="button"
                  onClick={() => {
                    setEngine2D('gemini');
                    try { window.localStorage.setItem('lumiere_2d_engine', 'gemini'); } catch {}
                  }}
                  style={{
                    padding: '7px 10px',
                    borderRadius: 8,
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    border: engine2D === 'gemini' ? '1.5px solid #0B1B17' : '1px solid #DDD5C7',
                    background: engine2D === 'gemini' ? '#0B1B17' : '#FAF8F5',
                    color: engine2D === 'gemini' ? '#FAF8F5' : '#4A5650',
                  }}
                >
                  ✦ Gemini Cloud (Instant)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEngine2D('flux');
                    try { window.localStorage.setItem('lumiere_2d_engine', 'flux'); } catch {}
                  }}
                  style={{
                    padding: '7px 10px',
                    borderRadius: 8,
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    border: engine2D === 'flux' ? '1.5px solid #0B1B17' : '1px solid #DDD5C7',
                    background: engine2D === 'flux' ? '#0B1B17' : '#FAF8F5',
                    color: engine2D === 'flux' ? '#FAF8F5' : '#4A5650',
                  }}
                >
                  Colab GPU (FLUX)
                </button>
              </div>

              {engine2D === 'gemini' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <input
                    type="password"
                    className="bespoke-input"
                    placeholder="Gemini API Key (AIza...) — optional if set in Vercel"
                    value={geminiApiKey}
                    onChange={e => {
                      const val = e.target.value;
                      setGeminiApiKey(val);
                      try { window.localStorage.setItem('lumiere_gemini_api_key', val); } catch {}
                    }}
                  />
                  <span style={{ fontSize: 10.5, color: '#6B726E' }}>
                    Fast cloud 2D editing &amp; Prompt-Only generation (Nano Banana 2.1 · Zero GPU OOM)
                  </span>
                </div>
              ) : (
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input
                    type="url"
                    className="bespoke-input"
                    placeholder="https://xxxx.trycloudflare.com"
                    value={colabUrl}
                    onChange={e => {
                      setColabUrl(e.target.value);
                      if (colabStatus !== 'idle') setColabStatus('idle');
                      setColabErr(null);
                    }}
                  />
                  <button
                    type="button"
                    className="bespoke-btn-secondary"
                    disabled={!colabUrl.trim() || colabStatus === 'checking'}
                    onClick={() => void handleConnectColab()}
                    style={{ flexShrink: 0 }}
                  >
                    {colabStatus === 'checking' ? (
                      <Loader2 size={13} className="bespoke-spin" />
                    ) : colabStatus === 'connected' ? (
                      <CheckCircle2 size={13} color="#059669" />
                    ) : (
                      <Link2 size={13} />
                    )}
                    {colabStatus === 'checking' ? 'Checking…' : colabStatus === 'connected' ? 'Verified' : 'Connect'}
                  </button>
                </div>
              )}
              {colabErr && <span style={{ fontSize: 11, color: '#991B1B' }}>{colabErr}</span>}
            </div>

            <div className="bespoke-section-group">
              <span className="bespoke-section-label">Center Diamond</span>
              <div className="bespoke-grid-3">
                <label className="bespoke-field">
                  <span>Shape</span>
                  <select className="bespoke-select" value={mainShape} onChange={e => setMainShape(e.target.value)}>
                    {MAIN_SHAPES.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                </label>
                <label className="bespoke-field">
                  <span>Size</span>
                  <select className="bespoke-select" value={mainSize} onChange={e => setMainSize(e.target.value)}>
                    {Object.keys(STONE_SIZE_MM).map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                </label>
                <label className="bespoke-field">
                  <span>Color</span>
                  <select className="bespoke-select" value={mainColor} onChange={e => setMainColor(e.target.value)}>
                    {GEM_COLORS.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                </label>
              </div>
            </div>

            <div className="bespoke-section-group">
              <span className="bespoke-section-label">Side Pavé Diamonds</span>
              <div className="bespoke-grid-3">
                <label className="bespoke-field">
                  <span>Shape</span>
                  <select className="bespoke-select" value={sideShape} onChange={e => setSideShape(e.target.value)}>
                    {SIDE_SHAPES.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                </label>
                <label className="bespoke-field">
                  <span>Size</span>
                  <select className="bespoke-select" value={sideSize} onChange={e => setSideSize(e.target.value)}>
                    {SIDE_SIZES.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                </label>
                <label className="bespoke-field">
                  <span>Color</span>
                  <select className="bespoke-select" value={sideColor} onChange={e => setSideColor(e.target.value)}>
                    {GEM_COLORS.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                </label>
              </div>
            </div>

            <div className="bespoke-section-group">
              <span className="bespoke-section-label">Metal &amp; Fit</span>
              <div className="bespoke-grid-2">
                <label className="bespoke-field">
                  <span>Metal Alloy</span>
                  <select className="bespoke-select" value={metal} onChange={e => setMetal(e.target.value)}>
                    {METALS.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                </label>
                <label className="bespoke-field">
                  <span>Ring Size</span>
                  <select className="bespoke-select" value={ringSize} onChange={e => setRingSize(e.target.value)}>
                    {Object.keys(RING_SIZE_DIAMETER_MM).map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                </label>
              </div>
            </div>

            <input
              type="text"
              className="bespoke-input"
              placeholder={
                origFile
                  ? 'Optional jewelry tweak (e.g. double halo, milgrain prongs)'
                  : 'Describe jewelry to generate (e.g. 18k rose gold heart diamond ring with pink pave halo)'
              }
              value={customNote}
              onChange={e => setCustomNote(e.target.value)}
            />

            {error && <div className="bespoke-error">{error}</div>}
            {successMsg && <div className="bespoke-success">{successMsg}</div>}

            <div className="bespoke-grid-2">
              <button
                type="button"
                className="bespoke-btn-secondary"
                disabled={!hasAny2DInput || editing2D}
                onClick={handlePreview2D}
              >
                {editing2D ? <Loader2 size={14} className="bespoke-spin" /> : <Wand2 size={14} />}
                {editing2D ? 'Generating 2D…' : origFile ? 'Preview 2D' : 'Generate 2D'}
              </button>

              <button
                type="button"
                className="bespoke-btn-gold"
                disabled={!activePreviewUrl || generating3D || editing2D}
                onClick={handleGenerate3D}
              >
                <Sparkles size={14} />
                {generating3D ? 'Generating…' : 'Generate'}
              </button>
            </div>

            <GemMetalBomTable bom={displayedBom} compact />
          </div>

          {activeDesign && (
            <div className="bespoke-card">
              <div className="bespoke-card-header">
                <span className="bespoke-card-title">
                  <span className="bespoke-step-num">3</span>
                  Send to Verified Boutique
                </span>
                <span className="bespoke-status-badge">{activeDesign.referenceCode}</span>
              </div>

              {activeDesign.quotePriceFormatted && (
                <div className="bespoke-success">
                  <strong>Boutique Quote:</strong> {activeDesign.quotePriceFormatted}
                  {activeDesign.estimatedLeadDays ? ` · Est. ${activeDesign.estimatedLeadDays} days` : ''}
                  {activeDesign.shopkeeperNotes ? ` — ${activeDesign.shopkeeperNotes}` : ''}
                </div>
              )}

              <label className="bespoke-field">
                <span>Choose Boutique Salon</span>
                <select
                  className="bespoke-select"
                  value={selectedBoutiqueId}
                  onChange={e => setSelectedBoutiqueId(e.target.value)}
                >
                  {boutiques.length === 0 ? (
                    <option value="">No verified boutiques available</option>
                  ) : (
                    boutiques.map(b => (
                      <option key={b.id} value={b.id}>
                        {b.name} — {b.location}
                      </option>
                    ))
                  )}
                </select>
              </label>

              <div className="bespoke-grid-2">
                <button
                  type="button"
                  className="bespoke-btn-primary"
                  disabled={!selectedBoutiqueId || submitting}
                  onClick={handleSubmitToBoutique}
                >
                  <Send size={13} />
                  {submitting ? 'Sending…' : activeDesign.boutique ? 'Resend to Salon' : 'Send to Salon'}
                </button>

                {onOpenBoutiques && (
                  <button type="button" className="bespoke-btn-secondary" onClick={onOpenBoutiques}>
                    <Store size={13} />
                    Salon Chat
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="bespoke-card">
            <div className="bespoke-card-header">
              <span className="bespoke-card-title">
                <History size={14} color="#8C6D2E" />
                My Saved 3D Designs ({savedDesigns.length})
              </span>
            </div>

            {savedDesigns.length === 0 ? (
              <p style={{ fontSize: 12, color: '#6B726E' }}>
                Your generated bespoke 3D designs and boutique quotes will appear here.
              </p>
            ) : (
              <div className="bespoke-list">
                {savedDesigns.map(d => (
                  <button
                    key={d.id}
                    type="button"
                    className={`bespoke-list-item ${activeDesign?.id === d.id ? 'selected' : ''}`}
                    onClick={() => handleOpenSavedDesign(d)}
                  >
                    {d.approvedImageBase64 || d.thumbnailUrl ? (
                      <img
                        src={d.approvedImageBase64 || d.thumbnailUrl || ''}
                        alt={d.title}
                        className="bespoke-list-thumb"
                      />
                    ) : (
                      <div className="bespoke-list-thumb" />
                    )}
                    <div className="bespoke-list-meta">
                      <span className="bespoke-list-name">{d.title}</span>
                      <span className="bespoke-list-sub">
                        {d.referenceCode}
                        {d.boutique ? ` · ${d.boutique.name}` : ''}
                        {d.quotePriceFormatted ? ` · ${d.quotePriceFormatted}` : ''}
                      </span>
                    </div>
                    <span className="bespoke-status-badge">{d.status.replace(/_/g, ' ')}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <BespokeJewelryViewer
          glbUrl={glbUrl}
          title={activeDesign ? activeDesign.title : '3D Atelier Preview'}
          referenceCode={activeDesign?.referenceCode}
          loadingLabel={loadingLabel}
          progressPct={progressPct}
          ringDiameterMm={RING_SIZE_DIAMETER_MM[ringSize] ?? 17.35}
          bomHints={bomHints}
          onMetalVolumeCm3={setMetalVolCm3}
          onGemBomComputed={handle3DBomComputed}
          showGlbDownload={true}
        />
      </div>
    </div>
  );
}
