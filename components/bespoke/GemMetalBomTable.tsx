'use client';

import React from 'react';
import type { JewelryGemMetalBom } from '@/lib/bespoke/gem-bom';

interface GemMetalBomTableProps {
  bom: JewelryGemMetalBom;
  compact?: boolean;
}

export default function GemMetalBomTable({ bom, compact = false }: GemMetalBomTableProps) {
  const cellPad = compact ? '4px 6px' : '6px 8px';
  const fontSize = compact ? 11 : 11.5;

  return (
    <div
      style={{
        border: '1px solid #E3DCD0',
        borderRadius: 12,
        background: '#FFFFFF',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        gap: 0,
      }}
    >
      {/* Header Bar */}
      <div
        style={{
          padding: compact ? '8px 10px' : '10px 12px',
          background: '#0B1B17',
          color: '#FAF8F5',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 6,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 700,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: '#E6C88B',
            }}
          >
            GEM &amp; METAL SPECIFICATION SHEET
          </span>
          <span style={{ fontSize: 10.5, color: 'rgba(250,248,245,0.72)' }}>
            {bom.overallDimensionsMm.maxSpanMm.toFixed(1)} MM
          </span>
        </div>
        <span
          style={{
            fontSize: 9.5,
            fontWeight: 700,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            padding: '2px 8px',
            borderRadius: 999,
            background:
              bom.source === 'vision-3d-hybrid' || bom.source === '3d-measured'
                ? 'rgba(16,185,129,0.22)'
                : 'rgba(230,200,139,0.2)',
            color:
              bom.source === 'vision-3d-hybrid' || bom.source === '3d-measured'
                ? '#A7F3D0'
                : '#F3DCAA',
            border:
              bom.source === 'vision-3d-hybrid' || bom.source === '3d-measured'
                ? '1px solid rgba(167,243,208,0.35)'
                : '1px solid rgba(230,200,139,0.35)',
          }}
        >
          {bom.source === 'vision-3d-hybrid'
            ? '✓ Vision + 3D Calibrated'
            : bom.source === '3d-measured'
              ? '✓ 3D Calibrated'
              : 'Pre-3D Estimate'}
        </span>
      </div>

      {/* Feature / Center Stones */}
      {bom.featureStones.length > 0 && (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize }}>
            <thead>
              <tr style={{ background: '#F6F2EA', color: '#3E4B44' }}>
                <th style={{ padding: cellPad, textAlign: 'left', borderBottom: '1px solid #E5DFD3', fontSize: 10, letterSpacing: '0.05em' }}>
                  FEATURE CUT
                </th>
                <th style={{ padding: cellPad, textAlign: 'left', borderBottom: '1px solid #E5DFD3', fontSize: 10, letterSpacing: '0.05em' }}>
                  STONE
                </th>
                <th style={{ padding: cellPad, textAlign: 'right', borderBottom: '1px solid #E5DFD3', fontSize: 10, letterSpacing: '0.05em' }}>
                  MM
                </th>
                <th style={{ padding: cellPad, textAlign: 'right', borderBottom: '1px solid #E5DFD3', fontSize: 10, letterSpacing: '0.05em' }}>
                  PCS
                </th>
                <th style={{ padding: cellPad, textAlign: 'right', borderBottom: '1px solid #E5DFD3', fontSize: 10, letterSpacing: '0.05em' }}>
                  TOTAL WT
                </th>
              </tr>
            </thead>
            <tbody>
              {bom.featureStones.map((f, i) => (
                <tr key={`${f.shape}-${f.sizeMmLabel}-${i}`} style={{ borderBottom: '1px solid #EFEAE0' }}>
                  <td style={{ padding: cellPad, fontWeight: 700, color: '#0B1B17' }}>{f.shape}</td>
                  <td style={{ padding: cellPad, color: '#3D4A43' }}>{f.stoneType}</td>
                  <td style={{ padding: cellPad, textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: '#1F2924' }}>
                    {f.sizeMmLabel}
                  </td>
                  <td style={{ padding: cellPad, textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                    {f.pcs}
                  </td>
                  <td style={{ padding: cellPad, textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 700, color: '#0B1B17' }}>
                    {f.totalWeightCt.toFixed(2)} tw
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Melee / Side Diamond Sieve Breakdown (Exact MatrixGold Format) */}
      <div style={{ overflowX: 'auto', borderTop: '1px solid #DFD7C8' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize }}>
          <thead>
            <tr style={{ background: '#F0ECE3', color: '#27342E' }}>
              <th style={{ padding: cellPad, textAlign: 'left', borderBottom: '1px solid #DFD7C8', fontSize: 10, letterSpacing: '0.05em' }}>
                SIEVE SIZE
              </th>
              <th style={{ padding: cellPad, textAlign: 'right', borderBottom: '1px solid #DFD7C8', fontSize: 10, letterSpacing: '0.05em' }}>
                DIA WT/PC
              </th>
              <th style={{ padding: cellPad, textAlign: 'right', borderBottom: '1px solid #DFD7C8', fontSize: 10, letterSpacing: '0.05em' }}>
                DIA MM
              </th>
              <th style={{ padding: cellPad, textAlign: 'right', borderBottom: '1px solid #DFD7C8', fontSize: 10, letterSpacing: '0.05em' }}>
                DIA PCS
              </th>
              <th style={{ padding: cellPad, textAlign: 'right', borderBottom: '1px solid #DFD7C8', fontSize: 10, letterSpacing: '0.05em' }}>
                DIA WT
              </th>
            </tr>
          </thead>
          <tbody>
            {bom.meleeSieveRows.length > 0 ? (
              bom.meleeSieveRows.map(m => (
                <tr key={m.sieveSize} style={{ borderBottom: '1px solid #EFEAE0' }}>
                  <td style={{ padding: cellPad, fontWeight: 700, color: '#0B1B17' }}>{m.sieveSize}</td>
                  <td style={{ padding: cellPad, textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: '#4A5650' }}>
                    {m.wtPerPc.toFixed(3)}
                  </td>
                  <td style={{ padding: cellPad, textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: '#4A5650' }}>
                    {m.diaMm.toFixed(2)}
                  </td>
                  <td style={{ padding: cellPad, textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                    {m.pcs}
                  </td>
                  <td style={{ padding: cellPad, textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 700, color: '#0B1B17' }}>
                    {m.totalWt.toFixed(2)}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5} style={{ padding: cellPad, textAlign: 'center', color: '#6B726E' }}>
                  Solitaire design (no melee pavé stones)
                </td>
              </tr>
            )}
            <tr style={{ background: '#F7F4EE', fontWeight: 700, color: '#0B1B17', borderBottom: '1px solid #DFD7C8' }}>
              <td colSpan={3} style={{ padding: cellPad }}>
                Total Melee ({bom.grandTotalPcs} All Stones · {bom.grandTotalWtCt.toFixed(2)} CTW)
              </td>
              <td style={{ padding: cellPad, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                {bom.meleeTotalPcs}
              </td>
              <td style={{ padding: cellPad, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                {bom.meleeTotalWtCt.toFixed(2)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Metal Casting Weights & Specific Gravity Ratios */}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize }}>
          <tbody>
            {bom.metalRows.map(mr => (
              <tr key={mr.karat} style={{ borderBottom: '1px solid #F1ECE3' }}>
                <td style={{ padding: cellPad, fontWeight: 700, color: '#8C6D2E', width: '22%' }}>
                  {mr.karat}
                </td>
                <td style={{ padding: cellPad, color: '#4A5650', width: '24%' }}>{mr.label}</td>
                <td style={{ padding: cellPad, fontWeight: 700, color: '#0B1B17', fontVariantNumeric: 'tabular-nums', width: '27%' }}>
                  {mr.weightGrams.toFixed(2)} GM
                </td>
                <td style={{ padding: cellPad, textAlign: 'right', color: '#5F6D66', fontVariantNumeric: 'tabular-nums', width: '27%' }}>
                  Ratio: {mr.ratio.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
