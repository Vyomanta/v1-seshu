'use client';

import React, { forwardRef } from 'react';

const ProgressBar = forwardRef<HTMLDivElement>(function ProgressBar(_, ref) {
  return (
    <div id="progress-container">
      <div id="progress-bar" ref={ref} />
    </div>
  );
});

export default ProgressBar;

