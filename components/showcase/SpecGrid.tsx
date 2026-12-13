'use client';

import React from 'react';

const SPECS = [
  { val: '100%', label: 'GIA & IGI CERTIFIED' },
  { val: '0.001s', label: '3D RAYTRACED VALUATION' },
  { val: 'SWISS', label: 'VAULT INSURED CUSTODY' },
];

export default function SpecGrid() {
  return (
    <div className="app-specs">
      {SPECS.map((spec, idx) => (
        <React.Fragment key={spec.label}>
          {idx > 0 && <div className="spec-separator" aria-hidden="true" />}
          <div className="spec-col">
            <span className="spec-val">{spec.val}</span>
            <span className="spec-label">{spec.label}</span>
          </div>
        </React.Fragment>
      ))}
    </div>
  );
}

