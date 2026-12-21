const { test, expect } = require('@playwright/test');
const { buildSync } = require('esbuild');
const path = require('node:path');

// Real Three.js/OrbitControls, with only browser/GPU calls observed. The test-only
// bundle exposes existing lifecycle exports; production gets no debug globals.
const harness = buildSync({
  stdin: { contents: `
    import './src/js/modules/star-map-entry.js';
    export { init, destroy } from './src/js/modules/star-map-3d.js';`,
  resolveDir: path.resolve(__dirname, '..') },
  bundle: true, format: 'iife', globalName: 'StarMapLifecycle', write: false,
}).outputFiles[0].text;

test.beforeEach(async ({ page }) => {
  await page.route('https://fonts.loli.net/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
  await page.addInitScript(() => {
    window.starAudit = { paints: 0, buffers: 0, programs: 0, skyUploads: 0, uploadErrors: [] };
    for (const Type of [WebGLRenderingContext, WebGL2RenderingContext]) {
      for (const method of ['texImage2D', 'texSubImage2D']) {
        const upload = Type.prototype[method];
        Type.prototype[method] = function (...args) {
          const result = upload.apply(this, args);
          if (this.canvas.id === 'bg-canvas' && args.at(-1) instanceof HTMLImageElement) {
            window.starAudit.skyUploads++;
            const error = this.getError();
            if (error !== this.NO_ERROR) window.starAudit.uploadErrors.push(error);
          }
          return result;
        };
      }
      for (const [method, field, delta] of [
        ['clear', 'paints', 1], ['createBuffer', 'buffers', 1], ['deleteBuffer', 'buffers', -1],
        ['createProgram', 'programs', 1], ['deleteProgram', 'programs', -1],
      ]) {
        const original = Type.prototype[method];
        Type.prototype[method] = function (...args) {
          const result = original.apply(this, args);
          if (this.canvas.id === 'bg-canvas' && (delta > 0 || args[0])) window.starAudit[field] += delta;
          return result;
        };
      }
    }
  });
});

async function skyReady(page, previous = 0) {
  await expect.poll(() => page.evaluate(() => starAudit.skyUploads)).toBeGreaterThan(previous);
  expect(await page.evaluate(() => starAudit.uploadErrors)).toEqual([]);
}

const paints = page => page.evaluate(() => window.starAudit.paints);
async function settled(page) {
  await page.waitForTimeout(250);
  const count = await paints(page);
  await page.waitForTimeout(250);
  expect(await paints(page)).toBe(count);
  return count;
}

test('formal star map keeps all three world details and navigation available', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/.ats/');
  await expect(page.locator('body')).not.toHaveClass(/star-map-fallback/);
  await expect.poll(() => paints(page)).toBeGreaterThan(0);
  for (const world of ['arknights', 'wh40k', 'ff14']) {
    const marker = page.locator(`#marker-${world}`);
    await expect(marker).toHaveAttribute('href', `./${world}.html`);
    await expect(marker).toHaveClass(/visible/);
    await marker.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#galaxy-detail')).toHaveAttribute('aria-hidden', 'false');
    await expect(page.locator('#detail-title')).not.toBeEmpty();
    await page.locator('#detail-enter-btn').click();
    await expect(page).toHaveURL(new RegExp(`/${world}\\.html$`));
    await page.goto('/.ats/');
  }
});

test('reduced motion repaints after drag, zoom and resize, then settles', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/.ats/');
  await expect.poll(() => paints(page)).toBeGreaterThan(0);
  // The overview leaves wheel scrolling to the page. Expand to use wheel zoom.
  await page.locator('#map-expand').click();
  await expect(page.locator('#map-expand')).toHaveAttribute('aria-pressed', 'true');
  const initial = await settled(page);
  const before = await page.locator('#marker-arknights').evaluate(el => el.style.left);
  const size = page.viewportSize();
  await page.mouse.move(size.width * .5, size.height * .7);
  await page.mouse.down();
  await page.mouse.move(size.width * .7, size.height * .6, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => paints(page)).toBeGreaterThan(initial);
  await expect.poll(() => page.locator('#marker-arknights').evaluate(el => el.style.left)).not.toBe(before);
  const dragged = await settled(page);
  await page.mouse.wheel(0, -200);
  await expect.poll(() => paints(page)).toBeGreaterThan(dragged);
  const zoomed = await settled(page);
  await page.setViewportSize({ width: size.width + 31, height: size.height + 23 });
  await expect.poll(() => paints(page)).toBeGreaterThan(zoomed);
  await expect.poll(() => page.locator('#bg-canvas').evaluate(el => el.clientWidth === innerWidth && el.clientHeight === innerHeight)).toBe(true);
  await settled(page);
});

test('live motion preference changes stop and resume WebGL drawing', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/.ats/');
  await expect.poll(() => paints(page)).toBeGreaterThan(3);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const stopped = await settled(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(() => paints(page)).toBeGreaterThan(stopped + 3);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await settled(page);
});

test('repeat lifecycle releases GPU buffers and programs without growth', async ({ page }) => {
  await page.route(/\/js\/star-map-3d\.js(?:\?|$)/, route => route.fulfill({ contentType: 'text/javascript', body: harness }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/.ats/');
  await expect.poll(() => paints(page)).toBeGreaterThan(0);
  await skyReady(page);
  const live = await page.evaluate(() => ({ buffers: starAudit.buffers, programs: starAudit.programs }));
  expect(live.buffers).toBeGreaterThan(0);
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => { StarMapLifecycle.destroy(); StarMapLifecycle.destroy(); });
    expect(await page.evaluate(() => ({ buffers: starAudit.buffers, programs: starAudit.programs })))
      .toEqual({ buffers: 0, programs: 0 });
    await settled(page);
    const uploads = await page.evaluate(() => starAudit.skyUploads);
    await page.evaluate(() => StarMapLifecycle.init('bg-canvas'));
    await skyReady(page, uploads);
    const current = await page.evaluate(() => ({ buffers: starAudit.buffers, programs: starAudit.programs }));
    expect(current).toEqual(live);
  }
});

test('renderer failure preserves static world links and navigation', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (this.id === 'bg-canvas' && /webgl/.test(type)) return null;
      return original.call(this, type, ...args);
    };
  });
  await page.goto('/.ats/');
  await expect(page.locator('body')).toHaveClass(/star-map-fallback/);
  await expect(page.locator('.star-map-fallback-message')).toBeVisible();
  await expect(page.locator('#map-motion')).toBeHidden();
  await expect.poll(() => page.locator('.map-sky img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  for (const world of ['arknights', 'wh40k', 'ff14']) {
    await expect(page.locator(`#marker-${world}`)).toBeVisible();
  }
  await page.locator('#marker-arknights').click();
  await expect(page).toHaveURL(/\/arknights\.html$/);
});

test('a first paint deferred while hidden still reaches the static fallback on failure', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    // Synthetic visibility exercises the deferred-paint handler; this is not
    // evidence of real operating-system tab suspension.
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    for (const Type of [WebGLRenderingContext, WebGL2RenderingContext]) {
      const clear = Type.prototype.clear;
      Type.prototype.clear = function (...args) {
        if (this.canvas.id === 'bg-canvas') throw new Error('synthetic deferred paint failure');
        return clear.apply(this, args);
      };
    }
  });
  await page.goto('/.ats/');
  await expect(page.locator('body')).not.toHaveClass(/star-map-fallback/);
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('body')).toHaveClass(/star-map-fallback/);
  expect(await page.evaluate(() => ({ buffers: starAudit.buffers, programs: starAudit.programs })))
    .toEqual({ buffers: 0, programs: 0 });
  expect(errors).toEqual([]);
  await page.locator('#marker-wh40k').click();
  await expect(page).toHaveURL(/\/wh40k\.html$/);
});

for (const cleanupThrows of [false, true]) {
test(`interaction failure releases the scene (cleanup throws: ${cleanupThrows})`, async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(cleanupThrows => {
    let failed = false;
    const abort = AbortController.prototype.abort;
    AbortController.prototype.abort = function (...args) {
      const result = abort.apply(this, args);
      if (failed && cleanupThrows) { failed = false; throw new Error('synthetic cleanup failure'); }
      return result;
    };
    const original = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type, ...args) {
      if (this.id === 'marker-wh40k' && type === 'click') {
        failed = true;
        throw new Error('synthetic marker listener failure');
      }
      return original.call(this, type, ...args);
    };
  }, cleanupThrows);
  await page.goto('/.ats/');
  await expect(page.locator('body')).toHaveClass(/star-map-fallback/);
  expect(await page.evaluate(() => ({ buffers: starAudit.buffers, programs: starAudit.programs })))
    .toEqual({ buffers: 0, programs: 0 });
  await settled(page);
  expect(errors).toEqual([]);
  await page.locator('#marker-ff14').click();
  await expect(page).toHaveURL(/\/ff14\.html$/);
});
}

test('an offscreen chart stops rendering until it is visible again', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: isMobile ? 390 : 1280, height: 560 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/.ats/');
  await expect.poll(() => paints(page)).toBeGreaterThan(3);
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await expect(page.locator('#star-map')).not.toBeInViewport();
  const stopped = await settled(page);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect.poll(() => paints(page)).toBeGreaterThan(stopped + 2);
});

test('the illustrated sky moves, can pause in place and resumes from the control', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/.ats/');
  await skyReady(page);
  const toggle = page.locator('#map-motion');
  await expect(toggle).toHaveAccessibleName('暂停星空动画');
  const target = page.locator('#bg-canvas');
  const frame = async () => {
    const { width, height } = await target.boundingBox();
    // A strip with no buttons. The label and play icon cannot affect this comparison.
    const clip = { x: 0, y: 124, width: Math.floor(width * .88), height: Math.floor(height * .32) };
    return page.screenshot({ clip });
  };
  const a = await frame();
  const count = await paints(page);
  await expect.poll(() => paints(page)).toBeGreaterThan(count + 5);
  expect((await frame()).equals(a)).toBe(false);
  await toggle.click();
  await expect(toggle).toHaveAccessibleName('播放星空动画');
  const paused = await settled(page);
  // The last WebGL frame may reach the compositor after the draw counter stops.
  // Establish a stable baseline, then test both the pixels and the draw counter.
  let baseline = await frame();
  await expect.poll(async () => {
    const previous = baseline;
    baseline = await frame();
    return baseline.equals(previous);
  }, { timeout: 2000 }).toBe(true);
  await page.waitForTimeout(240);
  expect((await frame()).equals(baseline)).toBe(true);
  expect(await paints(page)).toBe(paused);
  await page.locator('#map-expand').click();
  const still = await settled(page);
  await expect(toggle).toHaveAccessibleName('播放星空动画');
  await toggle.focus();
  await page.keyboard.press('Space');
  await expect.poll(() => paints(page)).toBeGreaterThan(still + 2);
  await expect(toggle).toHaveAccessibleName('暂停星空动画');
});

test('reduced motion allows opt-in and responsive sky upgrades have valid textures', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/.ats/');
  await skyReady(page);
  const toggle = page.locator('#map-motion');
  await expect(toggle).toHaveAccessibleName('播放星空动画');
  const stopped = await settled(page);
  const uploads = await page.evaluate(() => starAudit.skyUploads);
  await page.setViewportSize({ width: 1536, height: 864 });
  await skyReady(page, uploads);
  await expect.poll(() => page.locator('.map-sky img').evaluate(el => el.currentSrc)).toMatch(/\/nebula\.webp$/);
  const resized = await settled(page);
  expect(resized).toBeGreaterThan(stopped);
  await toggle.click();
  await expect.poll(() => paints(page)).toBeGreaterThan(resized + 2);
});
