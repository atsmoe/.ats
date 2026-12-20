import { init as initStarMap3D, destroy as destroyStarMap3D } from './star-map-3d.js';
import { initStarMap, destroyStarMap } from './star-map.js';
import { initNav } from './nav.js';

function showFallback(error) {
  document.body.classList.add('star-map-fallback');
  for (const cleanup of [destroyStarMap, destroyStarMap3D]) {
    try { cleanup(); }
    catch (cleanupError) { console.warn('[star-map] Scene cleanup failed.', cleanupError); }
  }
  console.warn('[star-map] Showing world links after scene rendering failed.', error);
}

function initSelections() {
  const shuffle = document.getElementById('map-shuffle');
  if (!shuffle) return;
  const columns = [...document.querySelectorAll('.map-selection')].map(column => [...column.children]);
  const controller = new AbortController();
  const { signal } = controller;
  let offset = 0;
  shuffle.hidden = false;
  shuffle.addEventListener('click', () => {
    offset++;
    for (const rows of columns) {
      rows.forEach((row, index) => { row.hidden = index !== offset % rows.length; });
    }
  }, { signal });
  window.addEventListener('pagehide', event => {
    if (!event.persisted) controller.abort();
  }, { signal });
}

function init() {
  initNav();
  initSelections();
  try {
    const view = initStarMap3D('bg-canvas', { onError: showFallback });
    initStarMap(view);
  } catch (error) { showFallback(error); }
}

init();
