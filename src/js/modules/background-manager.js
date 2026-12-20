/* ═══════════════════════════════════════════════════════════
   background-manager.js — Manage the optional two-dimensional star field
   ═══════════════════════════════════════════════════════════ */

import { BG_PRESETS } from './bg-presets.js';
import { ParticleBackground, getPerformanceTier } from './particle-background.js';

const PERF_TIER = getPerformanceTier();

export const BackgroundManager = {
  canvas: null,
  _active: null,
  _currentName: null,

  init(canvasId) {
    this.canvas = document.getElementById(canvasId);
  },

  /** Switch to a named particle preset. */
  async switchTo(name) {
    if (name === this._currentName) return;
    this._currentName = name;

    const preset = BG_PRESETS[name];
    if (!preset) { console.warn('Unknown background preset:', name); return; }

    // For extreme low-end (< 2GB RAM), skip canvas animation entirely
    if (PERF_TIER === 'low' && navigator.deviceMemory && navigator.deviceMemory < 2) {
      if (this.canvas) this.canvas.style.display = 'none';
      document.body.style.background = preset.baseBackground;
      return;
    }

    if (this.canvas) this.canvas.style.display = 'block';

    if (preset.type === 'particles') {
      if (this._active instanceof ParticleBackground) {
        this._active.loadPreset(name);
      } else {
        if (this._active) this._active.destroy();
        this._active = new ParticleBackground(this.canvas, preset);
      }
    }
  },

  destroy() {
    if (this._active) this._active.destroy();
    this._active = null;
  },
};
