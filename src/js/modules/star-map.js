let disposeInteraction;

export function destroyStarMap() {
  disposeInteraction?.();
  disposeInteraction = null;
}

export function initStarMap(view) {
  destroyStarMap();
  const controller = new AbortController();
  const { signal } = controller;
  const listen = (node, type, handler) => node?.addEventListener(type, handler, { signal });
  const get = id => document.getElementById(id);
  const dialog = get('galaxy-detail');
  const enter = get('detail-enter-btn');
  const expand = get('map-expand');
  const controls = get('star-map')?.querySelector?.('.map-controls');
  const panels = [...dialog.querySelectorAll('[data-world-detail]')];
  const previews = [...dialog.querySelectorAll('[data-world-preview]')];
  const voyages = [...dialog.querySelectorAll('.voyage-switch a')];
  const steps = [...dialog.querySelectorAll('.voyage-steps i')];
  let currentVoyage = 0;
  let expanded = false;
  let trigger = null;

  function resetDialog() {
    // The native close event is queued. By the time it arrives the reader
    // may already have opened another world or moved on to a new control.
    if (dialog.open) return;
    dialog.classList.remove('active');
    dialog.setAttribute('inert', '');
    dialog.setAttribute('aria-hidden', 'true');
    if (trigger?.isConnected && document.activeElement === document.body) {
      trigger.focus({ preventScroll: true });
    }
    trigger = null;
  }

  function setExpanded(next) {
    expanded = next;
    document.body.classList.toggle('chart-open', next);
    expand.setAttribute('aria-pressed', String(next));
    expand.querySelector('span').textContent = next ? '收起星图' : '展开星图';
    view.setExpanded(next);
    expand.focus({ preventScroll: true });
  }

  disposeInteraction = () => {
    controller.abort();
    if (controls) controls.hidden = true;
    if (expanded) document.body.classList.remove('chart-open');
    if (trigger) {
      trigger = null;
      dialog.close?.();
      resetDialog();
    }
  };

  // Keep the reader's place in the voyage list when switching between stars.
  function stepVoyage(delta) {
    currentVoyage = (currentVoyage + delta + voyages.length) % voyages.length;
    voyages.forEach((link, index) => {
      link.hidden = index !== currentVoyage;
      steps[index].classList.toggle('lit', !link.hidden);
    });
  }
  for (const button of dialog.querySelectorAll('.voyage-switch button')) {
    listen(button, 'click', () => stepVoyage(Number(button.dataset.step)));
  }

  function open(marker, panel) {
    for (const preview of previews) preview.hidden = preview.dataset.worldPreview !== marker.dataset.world;
    for (const node of panels) node.hidden = node !== panel;
    const { title, sub, desc, cover } = panel.dataset;
    get('detail-title').textContent = title;
    get('detail-sub').textContent = sub;
    get('detail-desc').textContent = desc;
    get('detail-image').src = `./assets/images/observatory/${cover}-1080.webp`;
    enter.href = marker.href;
    dialog.dataset.system = marker.dataset.world;
    trigger = marker;
    dialog.removeAttribute('inert');
    dialog.setAttribute('aria-hidden', 'false');
    dialog.classList.add('active');
    dialog.showModal();
    dialog.scrollTop = 0;
  }

  // Preserve open-in-new-tab, copying the URL, and the plain anchor fallback.
  for (const marker of document.querySelectorAll('.galaxy-marker')) {
    const panel = panels.find(node => node.dataset.worldDetail === marker.dataset.world);
    if (!panel || typeof dialog.showModal !== 'function') continue;
    marker.setAttribute('aria-haspopup', 'dialog');
    listen(marker, 'click', event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.defaultPrevented) return;
      event.preventDefault();
      open(marker, panel);
    });
    listen(marker, 'keydown', event => {
      if (event.key !== ' ' || event.isComposing || event.repeat || event.defaultPrevented) return;
      event.preventDefault();
      open(marker, panel);
    });
    signal.addEventListener('abort', () => marker.removeAttribute('aria-haspopup'), { once: true });
  }
  listen(get('detail-close'), 'click', () => dialog.close());
  listen(dialog, 'click', event => {
    if (event.target === dialog) dialog.close();
  });
  listen(dialog, 'close', resetDialog);
  listen(expand, 'click', () => setExpanded(!expanded));
  listen(get('map-reset'), 'click', () => view.reset());
  listen(get('map-plus'), 'click', () => view.zoom(0.85));
  listen(get('map-minus'), 'click', () => view.zoom(1 / 0.85));
  listen(document, 'keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || dialog.open || !expanded) return;
    event.preventDefault();
    setExpanded(false);
  });
  listen(window, 'pagehide', event => {
    if (!event.persisted) destroyStarMap();
  });
  if (controls) controls.hidden = false;
}
