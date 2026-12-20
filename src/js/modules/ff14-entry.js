import { bindCatalogLink } from './catalog-links.js';
import {
  ff14SelectionUrl,
  legacyFf14Destination,
  resolveFf14Selection,
} from './ff14-routing.js';

import { ANIM } from './anim-tokens.js';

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

function initCrystal() {
  const crystal = document.querySelector('.ff-echo-crystal');
  if (!crystal) return;
  const [featured, ...journeys] = document.querySelectorAll('.ff-echo-answer a');
  if (!journeys.length) return;
  const flare = crystal.querySelector('.ff-echo-flare');
  const orbit = crystal.querySelector('.ff-echo-orbit');
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  let current = featured;
  let remaining = [];
  let effects = [];
  const stop = () => effects.splice(0).forEach(effect => effect.cancel());
  interactionController.signal.addEventListener('abort', stop, { once: true });
  listen(motion, 'change', stop);
  crystal.hidden = false;
  listen(crystal, 'click', () => {
    // Draw without replacement. Do not repeat the last stop when the bag refills.
    if (!remaining.length) remaining = [...journeys];
    const choices = remaining.filter(item => item.hash !== current.hash);
    const next = choices[Math.floor(Math.random() * choices.length)] || remaining[0];
    remaining.splice(remaining.indexOf(next), 1);
    stop();
    current.hidden = true;
    next.hidden = false;
    current = next;
    if (!motion.matches || !crystal.animate) return;
    const glow = { duration: ANIM.duration.acquire, easing: ANIM.easing.out };
    effects = [
      flare.animate([
        { transform: 'scale(.35)', opacity: 0 },
        { opacity: 1, offset: .22 },
        { transform: 'scale(1.14)', opacity: 0 },
      ], glow),
      orbit.animate([{ transform: 'rotate(-36deg)' }, { transform: 'rotate(0deg)' }], glow),
      next.animate([{ opacity: .15, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], {
        duration: ANIM.duration.slow, easing: ANIM.easing.out,
      }),
    ];
  });
}

function initJourneyRoad(picker, reader, ids, select) {
  const nav = reader.querySelector('.ff-page-turn');
  const stops = [...nav.querySelectorAll('button')];
  const paths = picker.parentElement.querySelectorAll('.ff-constellation-path');
  let index = 0;
  nav.hidden = false;

  function turn(step) {
    // A second swipe must hit the new page, not a link moving under the finger.
    if (ids[index + step]) select(ids[index + step], { reveal: true, pageTurn: true });
  }
  for (const button of stops) listen(button, 'click', () => turn(Number(button.dataset.voyageStep)));

  // Keep vertical scrolling, text selection and the system edge gestures native.
  let start;
  listen(reader, 'touchstart', event => {
    const finger = event.touches[0];
    start = null;
    if (event.touches.length !== 1 || event.target.closest('a,button') || finger.clientX < 28 || finger.clientX > innerWidth - 28) return;
    start = { x: finger.clientX, y: finger.clientY, id: finger.identifier };
  });
  listen(reader, 'touchcancel', () => { start = null; });
  listen(reader, 'touchend', event => {
    if (!start || !window.getSelection()?.isCollapsed) return;
    const finger = event.changedTouches[0];
    const origin = start;
    start = null;
    if (finger.identifier !== origin.id) return;
    const x = finger.clientX - origin.x;
    const y = finger.clientY - origin.y;
    if (Math.abs(x) > 60 && Math.abs(x) > Math.abs(y) * 2) turn(x < 0 ? 1 : -1);
  });

  return next => {
    index = next;
    nav.querySelector('span').textContent = `第 ${index + 1} 段 / 共 ${ids.length} 段`;
    stops[0].disabled = index === 0;
    stops[1].disabled = index === ids.length - 1;
    for (const path of paths) {
      [...path.children].forEach((part, i) => part.classList.toggle('has-passed', i < index));
    }
  };
}

function initPrism(picker, reader, buttons, ids, select) {
  const bearing = picker.querySelector('.ff-bearing');
  const known = reader.querySelector('.ff-known');
  const jump = known.querySelector('button');
  const recorded = buttons.filter(button => Number(button.dataset.count) > 0);
  const step = 360 / (buttons.length - 1);
  let direction = 0;
  let current = 0;
  let next;
  known.hidden = false;
  listen(jump, 'click', () => select(next.dataset.reflectionId, { reveal: true }));

  // One committed destination per drag. The dial takes the short way around
  // when crossing between the last numbered shard and the first.
  function point(index) {
    bearing.classList.toggle('is-visible', index > 0);
    if (!index) return;
    const turn = (index - 1) * step;
    direction += ((turn - direction) % 360 + 540) % 360 - 180;
    bearing.style.setProperty('--turn', direction + 'deg');
  }
  let drag;
  function angle(event) {
    const rect = picker.getBoundingClientRect();
    const x = event.clientX - rect.left - rect.width / 2;
    const y = event.clientY - rect.top - rect.height / 2;
    if (Math.hypot(x, y) < rect.width * .16) return 0;
    const degrees = (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360;
    return 1 + Math.round(degrees / step) % (buttons.length - 1);
  }
  function preview(event) {
    if (drag !== event.pointerId) return;
    const index = angle(event);
    buttons.forEach((button, i) => button.classList.toggle('is-aimed', i === index));
    point(index);
  }
  function clearPreview() {
    drag = null;
    for (const button of buttons) button.classList.remove('is-aimed');
    picker.classList.remove('is-turning');
    point(current);
  }
  listen(picker, 'pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || event.target.closest('button, a')) return;
    drag = event.pointerId;
    picker.classList.add('is-turning');
    picker.setPointerCapture(drag);
    preview(event);
  });
  listen(picker, 'pointermove', preview);
  listen(picker, 'pointerup', event => {
    if (drag !== event.pointerId) return;
    const destination = angle(event);
    select(ids[destination], { reveal: true });
    clearPreview();
  });
  listen(picker, 'lostpointercapture', clearPreview);

  return target => {
    current = target;
    point(target);
    next = recorded.find(button => buttons.indexOf(button) > target) || recorded[0];
    jump.textContent = next.querySelector('strong').textContent + ' →';
    known.querySelector('span').textContent = '下一处有记录的世界';
  };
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
  const updateLens = parameter === 'journey'
    ? initJourneyRoad(picker, reader, allowedIds, select)
    : initPrism(picker, reader, buttons, allowedIds, select);
  const back = reader.querySelector('.ff-back-to-picker');
  if (back) {
    back.hidden = false;
    listen(back, 'click', () => {
      const active = buttons.find(button => button.tabIndex === 0);
      active?.focus({ preventScroll: true });
      active?.scrollIntoView({ block: 'center' });
    });
  }

  function select(selection, { updateUrl = true, focus = false, reveal = false, pageTurn = false } = {}) {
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

    updateLens(targetIndex);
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
        reader.scrollIntoView({ block: 'start', behavior: updateUrl && !pageTurn ? 'auto' : 'instant' });
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      } else if (heading.getBoundingClientRect().bottom > innerHeight || heading.getBoundingClientRect().top < 80) {
        picker.scrollIntoView({ block: 'start', behavior: updateUrl ? 'auto' : 'instant' });
      }
    }
  }

  for (const [index, button] of buttons.entries()) {
    bindCatalogLink(button, () => select(button.dataset[buttonDataKey], { reveal: true }), interactionController.signal);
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
  const query = new URLSearchParams(location.search).get(parameter);
  const fromHash = initial === location.hash.slice(1);
  // A click on a native link already created its history entry. Keep the
  // share URL consistent without adding a second Back step.
  if (fromHash && query && query !== initial) {
    history.replaceState(history.state, '', ff14SelectionUrl(location.href, parameter, initial));
  }
  select(initial, { updateUrl: false, reveal: fromHash || initial === query });
  reader.classList.add('is-interactive');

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
  listen(window, 'pagehide', event => {
    if (!event.persisted) destroyFf14Entry();
  });
  const legacyDestination = pageType === 'ff14-home'
    ? legacyFf14Destination(location.search, location.hash)
    : null;
  if (legacyDestination) {
    location.replace(`./${legacyDestination}`);
    return;
  }

  if (pageType === 'ff14-home') initCrystal();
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
