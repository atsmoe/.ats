import {
  ff14SelectionUrl,
  legacyFf14Destination,
  resolveFf14Selection,
} from './ff14-routing.js';

let interactionController = null;

function listen(node, type, handler) {
  node.addEventListener(type, handler, { signal: interactionController.signal });
}

function pushSelection(parameter, value) {
  const nextUrl = ff14SelectionUrl(location.href, parameter, value);
  if (nextUrl === `${location.pathname}${location.search}${location.hash}`) return;
  history.pushState(
    { ff14Selection: { parameter, value } },
    '',
    nextUrl,
  );
}

function initSelectableLens({
  parameter,
  buttonSelector,
  panelSelector,
  buttonDataKey,
  panelDataKey,
}) {
  const buttons = [...document.querySelectorAll(buttonSelector)];
  const panels = [...document.querySelectorAll(panelSelector)];
  if (buttons.length === 0 || panels.length === 0) return;

  const allowedIds = buttons.map(button => button.dataset[buttonDataKey]);

  const picker = buttons[0].parentElement;
  const reader = panels[0].parentElement;
  const back = reader.querySelector('.ff-back-to-picker');
  if (back) {
    back.hidden = false;
    listen(back, 'click', () => {
      const active = buttons.find(button => button.tabIndex === 0);
      active?.focus({ preventScroll: true });
      active?.scrollIntoView({ block: 'center' });
    });
  }

  function select(selection, { updateUrl = true, focus = false, reveal = false } = {}) {
    const targetIndex = allowedIds.indexOf(selection);
    if (targetIndex < 0) return;

    for (const button of buttons) {
      const active = button.dataset[buttonDataKey] === selection;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
      button.tabIndex = active ? 0 : -1;
    }
    for (const panel of panels) {
      panel.hidden = panel.dataset[panelDataKey] !== selection;
    }

    reader.scrollTop = 0;
    if (updateUrl) pushSelection(parameter, selection);
    const button = buttons[targetIndex];
    if (focus) button.focus();
    if (reveal) {
      // On a single column layout the change can land several screens away.
      // Keep the picker in place while stepping between items with arrow keys.
      const panel = panels.find(node => !node.hidden);
      const heading = panel.querySelector('h2');
      if (back?.getClientRects().length) {
        reader.scrollIntoView({ block: 'start', behavior: updateUrl ? 'auto' : 'instant' });
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      } else if (heading.getBoundingClientRect().bottom > innerHeight || !updateUrl) {
        picker.scrollIntoView({ block: 'start', behavior: updateUrl ? 'auto' : 'instant' });
      }
    }
  }

  for (const [index, button] of buttons.entries()) {
    listen(button, 'click', () => select(button.dataset[buttonDataKey], { reveal: true }));
    listen(button, 'keydown', event => {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
      const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
      if (!keys.includes(event.key)) return;
      event.preventDefault();

      let nextIndex = index;
      if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = buttons.length - 1;
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        nextIndex = (index - 1 + buttons.length) % buttons.length;
      } else {
        nextIndex = (index + 1) % buttons.length;
      }
      select(allowedIds[nextIndex], { focus: true });
    });
  }

  const initial = resolveFf14Selection(
    location.search,
    location.hash,
    parameter,
    allowedIds,
  );
  const requested = new URLSearchParams(location.search).get(parameter) || location.hash.slice(1);
  select(initial, { updateUrl: false, reveal: initial === requested });

  listen(window, 'popstate', () => {
    const selection = resolveFf14Selection(
      location.search,
      location.hash,
      parameter,
      allowedIds,
    );
    select(selection, { updateUrl: false, focus: false });
  });
}

export function destroyFf14Entry() {
  interactionController?.abort();
  interactionController = null;
}

export function initFf14Entry() {
  destroyFf14Entry();
  interactionController = new AbortController();

  const pageType = document.body.dataset.page;
  const legacyDestination = pageType === 'ff14-home'
    ? legacyFf14Destination(location.search, location.hash)
    : null;
  if (legacyDestination) {
    location.replace(`./${legacyDestination}`);
    return;
  }

  if (pageType === 'ff14-reflections') {
    initSelectableLens({
      parameter: 'reflection',
      buttonSelector: '[data-reflection-id]',
      panelSelector: '[data-reflection-panel]',
      buttonDataKey: 'reflectionId',
      panelDataKey: 'reflectionPanel',
    });
  }
  if (pageType === 'ff14-journeys') {
    initSelectableLens({
      parameter: 'journey',
      buttonSelector: '[data-journey-id]',
      panelSelector: '[data-journey-panel]',
      buttonDataKey: 'journeyId',
      panelDataKey: 'journeyPanel',
    });
  }
}
