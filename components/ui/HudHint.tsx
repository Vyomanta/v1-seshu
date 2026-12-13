'use client';

import React, { forwardRef } from 'react';

const HudHint = forwardRef<HTMLDivElement>(function HudHint(_, ref) {
  return (
    <div id="hud-hint" ref={ref}>
      Drag to Rotate • Scroll to Shatter &amp; Reattach
    </div>
  );
});

export default HudHint;

