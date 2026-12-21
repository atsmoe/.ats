import { initNav } from './nav.js';
import { ANIM } from './anim-tokens.js';

// This entry is a deferred module. All archive pages share the same navigation
// and background, even if an optional reader or its data cannot be loaded.
const { page: pageType, world: worldId } = document.body.dataset;

function startShell() {
  initNav();
  const overlay = document.getElementById('portal-arrival');
  if (overlay) {
    overlay.style.transition = `opacity ${ANIM.duration.normal}ms ${ANIM.easing.out}`;
    overlay.style.pointerEvents = 'none';
    overlay.style.opacity = '0';
  }
  if (document.getElementById('bg-canvas')) {
    import('./background-manager.js').then(({ BackgroundManager }) => {
      BackgroundManager.init('bg-canvas');
      return BackgroundManager.switchTo(worldId || 'star-map');
    }).catch(error => console.warn('Background unavailable', error));
  }
}

async function startPage() {
  if (pageType === 'world') {
    const { initChronicle } = await import('./chronicle-entry.js');
    return initChronicle(worldId);
  }
  if (pageType === 'arknights-stories' || pageType === 'arknights-is-index') {
    const { initFieldIndex } = await import('./terra-field-index.js');
    return initFieldIndex(pageType);
  }
  if (worldId === 'arknights') {
    const { initArknightsEntry } = await import('./arknights-entry.js');
    return initArknightsEntry();
  }
  if (pageType === 'ff14-index') {
    const { initFf14Index } = await import('./ff14-index.js');
    return initFf14Index();
  }
  if (worldId === 'ff14') {
    const { initFf14Entry } = await import('./ff14-entry.js');
    return initFf14Entry();
  }
  if (worldId === 'wh40k') {
    const { initWh40kEntry } = await import('./wh40k-entry.js');
    return initWh40kEntry();
  }
}

function showLoadError(error) {
  console.error('Archive unavailable', error);
  document.body.classList.remove('ark-spoiler-locked');
  const notice = document.getElementById('archive-load-error');
  if (!notice || !notice.hidden) return;
  notice.hidden = false;
  notice.querySelector('button').addEventListener('click', () => location.reload(), { once: true });
}

startShell();
startPage().catch(showLoadError);
if (document.querySelector('[data-reading-home]')) {
  import('./reading-home.js').then(({ initReadingHome }) => initReadingHome()).catch(showLoadError);
}
