/* ═══════════════════════════════════════════════════════════
   particle-background.js — Canvas-based star field engine
   ═══════════════════════════════════════════════════════════ */

import { BG_PRESETS } from './bg-presets.js';
import { ANIM } from './anim-tokens.js';

/* ── Performance tier detection ── */
export function getPerformanceTier() {
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const isLowMemory = navigator.deviceMemory && navigator.deviceMemory < 4;
  const isLowCores = navigator.hardwareConcurrency && navigator.hardwareConcurrency < 4;

  if (isLowMemory || (isMobile && isLowCores)) return 'low';
  if (isMobile) return 'standard';
  return 'high';
}

const PERF_TIER = getPerformanceTier();

/* ── Utility ── */
function gaussRand(mean, stdev) {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return mean + stdev * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function starColor(colorTemp, alpha) {
  const r = Math.round(140 + colorTemp * 100);
  const g = Math.round(160 + colorTemp * 40);
  const b = Math.round(210 - colorTemp * 100);
  return `rgba(${r},${g},${b},${alpha})`;
}

/* ═══════════════════════════════════════════════════════════
   ParticleBackground
   ═══════════════════════════════════════════════════════════ */
export class ParticleBackground {
  constructor(canvas, preset) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.stars = [];
    this.nebulae = [];
    this.time = 0;
    this.mouse = { x: -1000, y: -1000, tx: -1000, ty: -1000 };
    this.animId = null;
    this._disposed = false;
    this._pageSuspended = false;
    this._resizeTimer = null;
    this._needsResize = false;
    this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    this._onMouse = (e) => { this.mouse.tx = e.clientX; this.mouse.ty = e.clientY; };
    this._onResize = () => {
      this._needsResize = true;
      clearTimeout(this._resizeTimer);
      if (document.hidden || this._pageSuspended) return;
      this._resizeTimer = setTimeout(() => this._syncAnimation(), ANIM.duration.fast);
    };
    this._onActivity = () => this._syncAnimation();
    this._onPageHide = event => {
      if (!event.persisted) { this.destroy(); return; }
      this._pageSuspended = true;
      this._syncAnimation();
    };
    this._onPageShow = () => {
      this._pageSuspended = false;
      this._needsResize ||= this.W !== window.innerWidth || this.H !== window.innerHeight;
      this._syncAnimation();
    };
    window.addEventListener('mousemove', this._onMouse);
    window.addEventListener('resize', this._onResize);
    document.addEventListener('visibilitychange', this._onActivity);
    this.motionQuery.addEventListener('change', this._onActivity);
    window.addEventListener('pagehide', this._onPageHide);
    window.addEventListener('pageshow', this._onPageShow);

    this.loadPreset(preset);
    this._resize();
    this._syncAnimation();
  }

  _resize() {
    this.W = this.canvas.width = window.innerWidth;
    this.H = this.canvas.height = window.innerHeight;
    this._rebuildNebulae();
    this._rebuildStars();
  }

  /* ── Nebula textures ── */
  _createNebulaTexture(size, palette) {
    const oc = document.createElement('canvas');
    oc.width = oc.height = size;
    const octx = oc.getContext('2d');
    const blobCount = 8 + Math.floor(Math.random() * 8);
    for (let i = 0; i < blobCount; i++) {
      const cx = size * (0.15 + Math.random() * 0.7);
      const cy = size * (0.15 + Math.random() * 0.7);
      const r = size * (0.12 + Math.random() * 0.4);
      const c = palette[Math.floor(Math.random() * palette.length)];
      const alpha = 0.025 + Math.random() * 0.065;
      const g = octx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${alpha})`);
      g.addColorStop(0.4, `rgba(${c[0]},${c[1]},${c[2]},${alpha * 0.6})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      octx.fillStyle = g;
      octx.fillRect(0, 0, size, size);
    }
    return oc;
  }

  _rebuildNebulae() {
    this.nebulae.length = 0;
    let count = this.preset.nebulaCount;
    if (PERF_TIER === 'low') count = Math.min(count, 3);
    // These textures only hold soft colour gradients. Display size need not
    // dictate the backing store (six full-size textures can exceed 200 MB).
    const resolution = PERF_TIER === 'high' ? 512 : 256;
    for (let i = 0; i < count; i++) {
      const size = Math.max(this.W, this.H) * (0.8 + Math.random() * 1.2);
      this.nebulae.push({
        texture: this._createNebulaTexture(Math.min(Math.ceil(size), resolution), this.preset.nebulaPalette),
        x: -size * 0.2 + Math.random() * (this.W + size * 0.4),
        y: -size * 0.2 + Math.random() * (this.H + size * 0.4),
        vx: (Math.random() - 0.5) * 0.04,
        vy: (Math.random() - 0.5) * 0.03,
        size,
        alpha: 0.4 + Math.random() * 0.6,
      });
    }
  }

  /* ── Stars ── */
  _edgeFade(x, y) {
    const m = 0.12;
    const fx = Math.min(1, x / (this.W * m), (this.W - x) / (this.W * m));
    const fy = Math.min(1, y / (this.H * m), (this.H - y) / (this.H * m));
    return Math.min(1, fx * fy);
  }

  _rebuildStars() {
    this.stars.length = 0;
    const mix = this.preset.starColorMix;
    const coreX = this.W * 0.48;
    const coreY = this.H * 0.44;

    const motif = this.preset.motif;
    const compact = PERF_TIER === 'standard' || this.W < 720;
    const starMultiplier = PERF_TIER === 'low' ? .5 : motif && compact ? .6 : 1;
    const effectiveStars = Math.round(this.preset.stars * starMultiplier);

    for (let i = 0; i < effectiveStars; i++) {
      let x, y;
      const type = Math.random();

      if (motif) {
        x = Math.random() * this.W;
        y = Math.random() * this.H;
      } else if (type < 0.25) {
        const angle = Math.random() * Math.PI * 2;
        const dist = Math.abs(gaussRand(0, Math.min(this.W, this.H) * 0.12));
        x = coreX + Math.cos(angle) * dist;
        y = coreY + Math.sin(angle) * dist * 0.7;
      } else if (type < 0.65) {
        const armIndex = Math.floor(Math.random() * 3);
        const baseAngle = (armIndex / 3) * Math.PI * 2 - 0.5;
        const maxDist = Math.max(this.W, this.H) * 0.75;
        const distFromCore = Math.random() * maxDist;
        const spiralAngle = baseAngle + (distFromCore / maxDist) * 5.5;
        const scatter = gaussRand(0, 80 + distFromCore * 0.6);
        const armAngle = spiralAngle + (scatter / (distFromCore + 10)) * 0.4;
        x = coreX + Math.cos(armAngle) * distFromCore;
        y = coreY + Math.sin(armAngle) * distFromCore * 0.55;
        x += (Math.random() - 0.5) * 120;
        y += (Math.random() - 0.5) * 80;
      } else {
        x = -this.W * 0.15 + Math.random() * this.W * 1.3;
        y = -this.H * 0.15 + Math.random() * this.H * 1.3;
      }

      x = Math.max(-60, Math.min(this.W + 60, x));
      y = Math.max(-60, Math.min(this.H + 60, y));

      const brightness = Math.pow(Math.random(), 3.5);
      const cr = Math.random();
      const colorTemp = cr < mix.cool
        ? Math.random() * 0.3
        : cr < mix.cool + mix.neutral
          ? 0.3 + Math.random() * 0.35
          : 0.65 + Math.random() * 0.35;

      // Speed is expressed in CSS pixels per second, with brighter particles
      // drifting faster at the near edge of the field.
      const depth = .3 + brightness;
      let vx = (Math.random() - .5) * 1.2;
      let vy = (Math.random() - .5) * 1.2;
      if (motif === 'dust') {
        vx = (14 + Math.random() * 10) * depth;
        vy = vx * .36;
      } else if (motif === 'ember') {
        vx = (Math.random() - .5) * 6;
        vy = -(16 + Math.random() * 12) * depth;
      } else if (motif === 'aether') {
        vx = 2 * depth;
        vy = -(2 + Math.random() * 5) * depth;
      }
      this.stars.push({
        x, y,
        radius: 0.25 + brightness * 2.5,
        brightness,
        colorTemp,
        twinklePhase: Math.random() * Math.PI * 2,
        twinkleSpeed: 0.15 + Math.random() * 3.5,
        twinkleAmp: 0.05 + Math.random() * 0.4,
        vx, vy,
      });
    }
    this.stars.sort((a, b) => a.brightness - b.brightness);
  }

  /* ── Rendering ── */
  _drawStarGlow(sx, sy, radius, brightness, colorTemp) {
    const ctx = this.ctx;
    for (let i = 3; i >= 0; i--) {
      const r = radius * (1 + i * 2.8);
      const a = brightness * 0.10 * (1 - i * 0.23);
      if (a < 0.005) continue;
      const g = ctx.createRadialGradient(sx, sy, radius * 0.4, sx, sy, r);
      g.addColorStop(0, starColor(colorTemp, a));
      g.addColorStop(0.6, starColor(colorTemp, a * 0.3));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
    }
  }

  _drawDiffractionSpike(sx, sy, length, brightness, colorTemp) {
    const ctx = this.ctx;
    const a = brightness * 0.18;
    [[0, 1], [1, 0]].forEach(([dx, dy]) => {
      const x1 = sx - length * dx, y1 = sy - length * dy;
      const x2 = sx + length * dx, y2 = sy + length * dy;
      const grad = ctx.createLinearGradient(x1, y1, x2, y2);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.44, starColor(colorTemp, a * 0.2));
      grad.addColorStop(0.5, starColor(colorTemp, a));
      grad.addColorStop(0.56, starColor(colorTemp, a * 0.2));
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(
        sx - length * dx - 0.35 * dy, sy - length * dy - 0.35 * dx,
        length * 2 * dx + 0.7 * dy, length * 2 * dy + 0.7 * dx
      );
    });
  }

  _drawMote({ x, y, radius, colorTemp }, motif, light) {
    const ctx = this.ctx;
    const r = radius * .78;
    if (motif === 'dust') {
      ctx.strokeStyle = `rgba(239,191,119,${.58 * light})`;
      ctx.lineWidth = .6 + r * .36;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - r * 3.5, y - r * 1.26);
      ctx.stroke();
      return;
    }
    if (motif === 'ember') {
      ctx.fillStyle = `rgba(250,${Math.round(86 + 96 * colorTemp)},64,${light * .8})`;
      ctx.beginPath();
      ctx.moveTo(x, y - 2 * r);
      ctx.lineTo(x + r, y + r);
      ctx.lineTo(x - r, y + 1.4 * r);
      ctx.closePath();
      ctx.fill();
      return;
    }

    if (light > .55 && PERF_TIER !== 'low') {
      this._drawStarGlow(x, y, r * 2, light, colorTemp);
      this._drawDiffractionSpike(x, y, r * 7, light, colorTemp);
    }
    ctx.fillStyle = `rgba(181,226,255,${light * .78})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawCoreGlow() {
    const ctx = this.ctx;
    const c = this.preset.coreGlow;
    const cx = this.W * 0.48;
    const cy = this.H * 0.44;
    const size = Math.max(this.W, this.H) * c.sizeRatio;
    const g = ctx.createRadialGradient(cx, cy, size * 0.25, cx, cy, size);
    g.addColorStop(0, `rgba(${c.r},${c.g},${c.b},${c.alpha})`);
    g.addColorStop(0.35, `rgba(${c.r},${c.g},${c.b},${c.alpha * 0.5})`);
    g.addColorStop(0.7, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - size, cy - size, size * 2, size * 2);
  }

  _frame(dt = 0) {
    const ctx = this.ctx;
    const W = this.W, H = this.H;
    const mouseInfluence = 140;
    const motif = this.preset.motif;
    this.time += dt;

    this.mouse.x += (this.mouse.tx - this.mouse.x) * 0.04;
    this.mouse.y += (this.mouse.ty - this.mouse.y) * 0.04;

    ctx.clearRect(0, 0, W, H);
    this._drawCoreGlow();

    // Nebulae
    this.nebulae.forEach(n => {
      n.x += n.vx * dt * 60;
      n.y += n.vy * dt * 60;
      if (n.x < -n.size) n.x = W + n.size;
      if (n.x > W + n.size) n.x = -n.size;
      if (n.y < -n.size) n.y = H + n.size;
      if (n.y > H + n.size) n.y = -n.size;
      ctx.globalAlpha = n.alpha;
      ctx.drawImage(n.texture, n.x - n.size / 2, n.y - n.size / 2, n.size, n.size);
      ctx.globalAlpha = 1;
    });

    // Stars
    this.stars.forEach(s => {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (motif === 'ember') s.x += Math.sin(this.time * 1.6 + s.twinklePhase) * dt * 9;
      if (motif === 'aether') s.x += Math.cos(this.time * .42 + s.twinklePhase) * dt * 4;
      if (s.x < -30) s.x = W + 30;
      if (s.x > W + 30) s.x = -30;
      if (s.y < -30) s.y = H + 30;
      if (s.y > H + 30) s.y = -30;

      const twinkle = 1 + Math.sin(this.time * s.twinkleSpeed + s.twinklePhase) * s.twinkleAmp;
      const b = s.brightness * twinkle;
      const dx = s.x - this.mouse.x;
      const dy = s.y - this.mouse.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      let mouseBoost = 1;
      if (dist < mouseInfluence) mouseBoost = 1 + (1 - dist / mouseInfluence) * 0.5;

      const ef = this._edgeFade(s.x, s.y);
      const eBrightness = Math.min(1, b * mouseBoost) * ef;
      if (eBrightness < 0.02) return;

      if (motif) {
        this._drawMote(s, motif, eBrightness);
        return;
      }
      const alpha = 0.12 + eBrightness * 0.88;
      if (s.brightness > 0.50 && ef > 0.15) {
        this._drawStarGlow(s.x, s.y, s.radius * 2, eBrightness, s.colorTemp);
      }
      if (s.brightness > 0.75 && ef > 0.25 && PERF_TIER !== 'low') {
        this._drawDiffractionSpike(s.x, s.y, s.radius * 8 + eBrightness * 18, eBrightness, s.colorTemp);
      }
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius * (0.5 + twinkle * 0.5), 0, Math.PI * 2);
      ctx.fillStyle = starColor(s.colorTemp, alpha);
      ctx.fill();
    });

    // Mouse halo
    if (this.mouse.x > 0 && this.mouse.y > 0) {
      const g = ctx.createRadialGradient(this.mouse.x, this.mouse.y, 0, this.mouse.x, this.mouse.y, mouseInfluence);
      g.addColorStop(0, 'rgba(180,200,230,0.025)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(this.mouse.x - mouseInfluence, this.mouse.y - mouseInfluence, mouseInfluence * 2, mouseInfluence * 2);
    }
  }

  _syncAnimation() {
    if (this._disposed) return;
    clearTimeout(this._resizeTimer);
    this._resizeTimer = null;
    if (document.hidden || this._pageSuspended) {
      this._stop();
      return;
    }
    if (this._needsResize) {
      this._resize();
      this._needsResize = false;
    }
    if (this.motionQuery.matches) {
      this._stop();
      this._frame();
      return;
    }
    this._start();
  }

  _stop() {
    if (this.animId !== null) cancelAnimationFrame(this.animId);
    this.animId = null;
  }

  _start() {
    if (this.animId !== null || this._disposed) return;

    const frameInterval = PERF_TIER === 'low' || this.preset.motif ? 33 : 16;
    let lastFrame = 0;

    const loop = (timestamp) => {
      this.animId = null;
      if (this._disposed || document.hidden || this._pageSuspended || this.motionQuery.matches) return;
      if (timestamp - lastFrame >= frameInterval) {
        this._frame(lastFrame ? Math.min(timestamp - lastFrame, 80) / 1000 : 0);
        lastFrame = timestamp;
      }
      this.animId = requestAnimationFrame(loop);
    };
    this.animId = requestAnimationFrame(loop);
  }

  loadPreset(nameOrPreset) {
    this.preset = (typeof nameOrPreset === 'string')
      ? (BG_PRESETS[nameOrPreset] || BG_PRESETS['star-map'])
      : nameOrPreset;
    document.body.style.background = this.preset.baseBackground;
    if (this.W > 0) {
      this._rebuildNebulae();
      this._rebuildStars();
      this._syncAnimation();
    }
  }

  destroy() {
    if (this._disposed) return;
    this._disposed = true;
    this._stop();
    clearTimeout(this._resizeTimer);
    this._resizeTimer = null;
    window.removeEventListener('mousemove', this._onMouse);
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onActivity);
    this.motionQuery.removeEventListener('change', this._onActivity);
    window.removeEventListener('pagehide', this._onPageHide);
    window.removeEventListener('pageshow', this._onPageShow);
    this.ctx.clearRect(0, 0, this.W, this.H);
  }
}
