import { legacyWh40kDestination } from './wh40k-routing.js';

let interactionController = null;

function replaceQuery(key, value) {
  const url = new URL(location.href);
  if (value) {
    url.searchParams.set(key, value);
    url.hash = value;
  } else {
    url.searchParams.delete(key);
    url.hash = '';
  }
  history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

function listen(node, type, handler) {
  node.addEventListener(type, handler, { signal: interactionController.signal });
}

function initFactionIndex() {
  const cards = [...document.querySelectorAll('[data-faction-id]')];
  const filters = [...document.querySelectorAll('[data-faction-filter]')];

  function filter(group) {
    const open = cards.find(card => card.id === location.hash.slice(1));
    if (open && group !== 'all' && open.dataset.factionGroup !== group) replaceQuery('faction', '');
    for (const card of cards) card.hidden = group !== 'all' && card.dataset.factionGroup !== group;
    for (const button of filters) {
      const active = button.dataset.factionFilter === group;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    }
  }

  for (const button of filters) listen(button, 'click', () => filter(button.dataset.factionFilter));
  for (const button of document.querySelectorAll('[data-faction-toggle]')) {
    listen(button, 'click', () => {
      const card = button.closest('[data-faction-id]');
      const detail = card?.querySelector('.wh-faction-detail');
      if (!card || !detail) return;
      const opening = detail.hidden;
      detail.hidden = !opening;
      card.classList.toggle('is-open', opening);
      button.setAttribute('aria-expanded', String(opening));
      replaceQuery('faction', opening ? card.dataset.factionId : '');
    });
  }

  function openRequested(requested) {
    const target = cards.find(card => card.dataset.factionId === requested);
    if (!target) return;
    if (target.hidden) filter('all');
    if (!target.classList.contains('is-open')) target.querySelector('[data-faction-toggle]').click();
    target.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  openRequested(new URLSearchParams(location.search).get('faction') || location.hash.slice(1));
  listen(window, 'hashchange', () => openRequested(location.hash.slice(1)));
}

function initWarZones() {
  const cards = [...document.querySelectorAll('[data-zone-id]')];
  const points = [...document.querySelectorAll('.wh-zone-point')];

  const status = document.querySelector('.wh-map-status');
  const current = () => points.find(point => point.classList.contains('is-active'));
  function label(point) {
    if (status) status.textContent = point?.getAttribute('aria-label') || '选择战区';
  }

  function select(zoneId, { reveal = false, focus = false } = {}) {
    const target = cards.find(card => card.dataset.zoneId === zoneId);
    if (zoneId && !target) return;
    for (const card of cards) {
      const active = card === target;
      card.classList.toggle('is-active', active);
      card.querySelector('.wh-zone-source').hidden = !active;
      card.querySelector('.wh-zone-trigger').setAttribute('aria-expanded', String(active));
    }
    for (const point of points) {
      const active = point.dataset.zoneTarget === zoneId;
      point.classList.toggle('is-active', active);
      point.setAttribute('aria-pressed', String(active));
    }
    label(current());
    replaceQuery('zone', zoneId);
    if (focus) target?.querySelector('.wh-zone-trigger').focus({ preventScroll: true });
    if (reveal) target?.scrollIntoView({ block: 'start', behavior: focus ? 'auto' : 'instant' });
  }

  for (const point of points) {
    listen(point, 'click', () => select(point.dataset.zoneTarget, { reveal: true, focus: true }));
    for (const type of ['pointerenter', 'focus']) listen(point, type, () => label(point));
    for (const type of ['pointerleave', 'blur']) listen(point, type, () => label(current()));
  }
  for (const card of cards) {
    listen(card.querySelector('.wh-zone-trigger'), 'click', () => {
      select(card.classList.contains('is-active') ? '' : card.dataset.zoneId);
    });
    listen(card.querySelector('.wh-return-map'), 'click', event => {
      event.preventDefault();
      const point = current();
      point?.focus({ preventScroll: true });
      document.getElementById('war-map').scrollIntoView({ block: 'start' });
    });
  }

  const requested = new URLSearchParams(location.search).get('zone') || location.hash.slice(1);
  if (requested) select(requested, { reveal: true });
  listen(window, 'hashchange', () => select(location.hash.slice(1), { reveal: true }));
}

export function destroyWh40kEntry() {
  interactionController?.abort();
  interactionController = null;
}

export function initWh40kEntry() {
  destroyWh40kEntry();
  interactionController = new AbortController();
  const pageType = document.body.dataset.page;
  const legacyDestination = pageType === 'wh40k-home'
    ? legacyWh40kDestination(location.search, location.hash)
    : null;
  if (legacyDestination) {
    location.replace(`./${legacyDestination}`);
    return null;
  }

  if (pageType === 'wh40k-factions') initFactionIndex();
  if (pageType === 'wh40k-war-zones') initWarZones();
}
