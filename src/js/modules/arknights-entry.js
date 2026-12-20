import { legacyArknightsDestination } from './arknights-routing.js';

async function initTopic() {
  const [{ loadWorldData }, { createWorldArchive }, {
    initIntegratedStrategyTopic, renderIntegratedStrategyError,
  }] = await Promise.all([
    import('./data-loader.js'),
    import('./world-archive.js'),
    import('./arknights-integrated-strategies.js'),
  ]);

  try {
    const archive = createWorldArchive(await loadWorldData('arknights'));
    initIntegratedStrategyTopic({ archive, contextId: document.body.dataset.context });
  } catch (error) {
    renderIntegratedStrategyError();
    document.body.classList.remove('ark-spoiler-locked');
  }
}

function initTerraMapDialog() {
  const dialog = document.getElementById('terra-map-dialog');
  const openButton = document.querySelector('[data-terra-map-open]');
  const closeButton = dialog?.querySelector('[data-terra-map-close]');
  const zoomButton = dialog?.querySelector('[data-terra-map-zoom]');
  const viewport = dialog?.querySelector('.terra-map-viewport');
  if (!dialog || !openButton || !closeButton || !zoomButton || !viewport) return;

  const clamp = value => Math.min(1, Math.max(0, value));

  function setZoomed(zoomed, focus = { x: 0.5, y: 0.5 }) {
    viewport.classList.toggle('is-zoomed', zoomed);
    zoomButton.setAttribute('aria-pressed', String(zoomed));
    zoomButton.textContent = zoomed ? '还原 1×' : '放大 2×';

    requestAnimationFrame(() => {
      if (!zoomed) {
        viewport.scrollTo({ left: 0, top: 0 });
        return;
      }

      viewport.scrollTo({
        left: clamp(focus.x) * viewport.scrollWidth - viewport.clientWidth / 2,
        top: clamp(focus.y) * viewport.scrollHeight - viewport.clientHeight / 2,
      });
    });
  }

  function toggleZoom(focus) {
    setZoomed(!viewport.classList.contains('is-zoomed'), focus);
  }

  const brief = document.querySelector('.terra-brief footer strong');
  if (brief) {
    const hint = brief.textContent;
    for (const pin of document.querySelectorAll('.terra-survey [data-pin-count]')) {
      const show = () => { brief.textContent = pin.textContent + ' · ' + pin.dataset.pinCount + ' 条记录 ↗'; };
      const clear = () => { brief.textContent = hint; };
      pin.addEventListener('pointerenter', show);
      pin.addEventListener('pointerleave', clear);
      pin.addEventListener('focus', show);
      pin.addEventListener('blur', clear);
    }
  }

  const atlas = document.querySelector('[data-atlas-launch]');
  if (atlas && typeof dialog.showModal === 'function') {
    atlas.hidden = false;
    atlas.addEventListener('click', () => dialog.showModal());
  }
  openButton.addEventListener('click', () => {
    if (typeof dialog.showModal === 'function') dialog.showModal();
  });
  closeButton.addEventListener('click', () => dialog.close());
  zoomButton.addEventListener('click', () => toggleZoom());
  viewport.addEventListener('dblclick', event => {
    const bounds = viewport.getBoundingClientRect();
    toggleZoom({
      x: (event.clientX - bounds.left) / bounds.width,
      y: (event.clientY - bounds.top) / bounds.height,
    });
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => setZoomed(false));
}

export async function initArknightsEntry() {
  const pageType = document.body.dataset.page;
  const legacyDestination = pageType === 'arknights-home'
    ? legacyArknightsDestination(location.search, location.hash)
    : null;
  if (legacyDestination) {
    location.replace(`./${legacyDestination}`);
    return null;
  }

  if (pageType === 'arknights-home') initTerraMapDialog();

  if (pageType === 'arknights-chronicle') {
    const { initArknightsChronicle } = await import('./arknights-chronicle-reader.js');
    return initArknightsChronicle();
  }

  if (pageType === 'arknights-is-topic') return initTopic();
  return null;
}
