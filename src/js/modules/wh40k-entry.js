import { bindCatalogLink } from './catalog-links.js';
import { ANIM } from './anim-tokens.js';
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

function initSignals() {
  const controls = document.querySelector('.wh-frequencies');
  const reports = document.querySelectorAll('[data-report]');
  const cover = document.querySelector('.world-cover');
  if (!controls || !reports.length) return;
  controls.hidden = false;
  const buttons = [...controls.children];
  for (const [index, button] of buttons.entries()) {
    button.tabIndex = button.getAttribute('aria-pressed') === 'true' ? 0 : -1;
    listen(button, 'keydown', event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const directions = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 };
      const delta = directions[event.key];
      if (!delta && event.key !== 'Home' && event.key !== 'End') return;
      const target = event.key === 'Home' ? buttons[0] : event.key === 'End' ? buttons.at(-1)
        : buttons[(index + delta + buttons.length) % buttons.length];
      event.preventDefault();
      target.focus();
      target.click();
    });
    listen(button, 'click', () => {
      if (button.getAttribute('aria-pressed') === 'true') return;
      for (const item of buttons) {
        item.tabIndex = item === button ? 0 : -1;
        item.setAttribute('aria-pressed', String(item === button));
      }
      for (const report of reports) report.hidden = report.dataset.report !== button.dataset.signal;
      const url = new URL(location.href);
      url.searchParams.set('signal', button.dataset.signal);
      history.replaceState(history.state, '', url);
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const ring = cover.querySelector('.world-inlay g[transform]');
        ring?.getAnimations().forEach(animation => animation.cancel());
        ring?.animate([{ rotate: '-65deg' }, { rotate: '0deg' }], { duration: ANIM.duration.acquire, easing: ANIM.easing.out });
      }
    });
  }
  const initial = new URLSearchParams(location.search).get('signal');
  buttons.find(button => button.dataset.signal === initial)?.click();
}

function chapterPicker(select) {
  const filter = links => links.filter(link => !select.value || link.dataset.chapter === select.value);
  function reset(links) {
    const counts = new Map();
    for (const { dataset: { chapter } } of links) counts.set(chapter, (counts.get(chapter) || 0) + 1);
    select.replaceChildren(new Option(`全部章节 · ${links.length} 条`, ''));
    for (const [chapter, count] of counts) select.add(new Option(`${chapter} · ${count} 条`, chapter));
    select.hidden = links.length < 6 || counts.size < 2;
  }
  return { reset, filter };
}

function initComparison(cards) {
  const selectors = [...document.querySelectorAll('[data-compare-side]')];
  const output = document.querySelector('.wh-common-records');
  const entries = new Map(cards.map(card => [
    card.id, [...card.querySelectorAll('[data-record]')],
  ]));
  const [first, second] = selectors;

  for (const card of cards) {
    const select = card.querySelector('.wh-chapter-select');
    const links = entries.get(card.id);
    const picker = chapterPicker(select);
    picker.reset(links);
    listen(select, 'change', () => {
      const visible = new Set(picker.filter(links));
      for (const link of links) link.hidden = !visible.has(link);
    });
  }

  const select = document.querySelector('.wh-concordance .wh-chapter-select');
  const picker = chapterPicker(select);
  let shared = [];
  const defaults = selectors.map(side => [...side.options].find(option => option.defaultSelected).value);

  function saveSelection() {
    const url = new URL(location.href);
    const pair = selectors.map(side => side.value).join(',');
    if (pair === defaults.join(',')) url.searchParams.delete('compare');
    else url.searchParams.set('compare', pair);
    if (select.value) url.searchParams.set('campaign', select.value);
    else url.searchParams.delete('campaign');
    history.replaceState({ ...history.state, commonScroll: 0 }, '', url);
  }

  function compare(campaign = '') {
    for (const selector of selectors) {
      const other = selector === first ? second : first;
      for (const option of selector.options) option.disabled = option.value === other.value;
    }
    const secondIds = new Set(entries.get(second.value).map(item => item.dataset.record));
    shared = entries.get(first.value).filter(link => secondIds.has(link.dataset.record));
    picker.reset(shared);
    if ([...select.options].some(option => option.value === campaign)) select.value = campaign;
    renderShared();
  }

  function renderShared() {
    const visible = picker.filter(shared);
    const count = document.createElement('p');
    count.textContent = shared.length ? `共同收录 · ${visible.length} 条` : '当前档案未收录双方的共同事件。';
    output.replaceChildren(count);
    output.scrollTop = 0;
    for (const record of visible) {
      const link = document.createElement('a');
      link.href = record.href;
      link.textContent = record.querySelector('strong').textContent + ' →';
      output.append(link);
    }
  }

  function restoreSelection() {
    const params = new URLSearchParams(location.search);
    const pair = (params.get('compare') || '').split(',');
    const valid = pair.length === 2 && pair[0] !== pair[1] && pair.every(id => entries.has(id));
    selectors.forEach((side, index) => { side.value = (valid ? pair : defaults)[index]; });
    compare(params.get('campaign'));
    output.scrollTop = history.state?.commonScroll || 0;
  }
  listen(output, 'click', () => {
    history.replaceState({ ...history.state, commonScroll: output.scrollTop }, '', location.href);
  });
  listen(select, 'change', () => { renderShared(); saveSelection(); });
  for (const selector of selectors) listen(selector, 'change', () => { compare(); saveSelection(); });
  listen(window, 'popstate', restoreSelection);
  restoreSelection();
}

function initFactionIndex() {
  const cards = [...document.querySelectorAll('[data-faction-id]')];
  const filters = [...document.querySelectorAll('[data-faction-filter]')];

  document.querySelector('.wh-roll-call').hidden = false;
  for (const button of filters) {
    const group = button.dataset.factionFilter;
    const count = cards.filter(card => group === 'all' || card.dataset.factionGroup === group).length;
    button.querySelector('span').textContent = String(count).padStart(2, '0');
  }
  initComparison(cards);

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
    bindCatalogLink(button, () => {
      const card = button.closest('[data-faction-id]');
      const detail = card?.querySelector('.wh-faction-detail');
      if (!card || !detail) return;
      const opening = detail.hidden;
      detail.hidden = !opening;
      card.classList.toggle('is-open', opening);
      button.setAttribute('aria-expanded', String(opening));
      replaceQuery('faction', opening ? card.dataset.factionId : '');
    }, interactionController.signal);
  }

  function openRequested(requested) {
    const target = cards.find(card => card.dataset.factionId === requested);
    if (!target) return;
    if (target.hidden) filter('all');
    if (!target.classList.contains('is-open')) target.querySelector('[data-faction-toggle]').click();
    target.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  const target = cards.find(card => card.id === location.hash.slice(1));
  openRequested(target?.id || new URLSearchParams(location.search).get('faction'));
  document.querySelector('.wh-catalog').classList.add('is-interactive');
  listen(window, 'hashchange', () => openRequested(location.hash.slice(1)));
}

function initWarZones() {
  const cards = [...document.querySelectorAll('[data-zone-id]')];
  const points = [...document.querySelectorAll('.wh-zone-point')];

  const map = document.getElementById('war-map');
  map.style.setProperty('--wh-scan', `${ANIM.duration.ambient}ms ${ANIM.easing.inOut}`);
  const coords = map.querySelector('.wh-coordinates');
  const status = map.querySelector('.wh-map-status');
  const current = () => points.find(point => point.classList.contains('is-active'));
  function label(point) {
    const title = point?.getAttribute('aria-label') || '选择战区';
    if (status.textContent === title) return;
    status.textContent = title;
    map.classList.toggle('is-tracking', Boolean(point));
    if (point) {
      const [x, y] = ['--x', '--y'].map(key => point.style.getPropertyValue(key));
      map.style.setProperty('--target-x', x);
      map.style.setProperty('--target-y', y);
      coords.textContent = `X ${parseInt(x, 10)} · Y ${parseInt(y, 10)}`;
    } else {
      coords.textContent = 'M42';
    }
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
    if (reveal && target) {
      const view = map.getBoundingClientRect();
      const panel = target.getBoundingClientRect();
      if (view.right < panel.left && panel.top >= view.top && panel.bottom <= window.innerHeight) return;
      target.scrollIntoView({ block: 'start', behavior: focus ? 'auto' : 'instant' });
    }
  }

  for (const point of points) {
    listen(point, 'keydown', event => {
      const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (!delta || event.altKey || event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      points[(points.indexOf(point) + delta + points.length) % points.length].focus();
    });
    bindCatalogLink(point, () => select(point.dataset.zoneTarget, { reveal: true, focus: true }), interactionController.signal);
    for (const type of ['pointerenter', 'focus']) listen(point, type, () => label(point));
    for (const type of ['pointerleave', 'blur']) listen(point, type, () => label(current()));
  }
  for (const card of cards) {
    const trigger = card.querySelector('.wh-zone-trigger');
    const point = points.find(item => item.dataset.zoneTarget === card.dataset.zoneId);
    for (const type of ['pointerenter', 'focus']) listen(trigger, type, () => label(point));
    for (const type of ['pointerleave', 'blur']) listen(trigger, type, () => label(current()));
    bindCatalogLink(trigger, () => {
      select(card.classList.contains('is-active') ? '' : card.dataset.zoneId);
    }, interactionController.signal);
    listen(card.querySelector('.wh-return-map'), 'click', event => {
      event.preventDefault();
      const point = current();
      point?.focus({ preventScroll: true });
      document.getElementById('war-map').scrollIntoView({ block: 'start' });
    });
  }

  const target = cards.find(card => card.id === location.hash.slice(1));
  const requested = target?.id || new URLSearchParams(location.search).get('zone');
  if (requested) select(requested, { reveal: true });
  document.querySelector('.wh-catalog').classList.add('is-interactive');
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

  if (pageType === 'wh40k-home') initSignals();
  if (pageType === 'wh40k-factions') initFactionIndex();
  if (pageType === 'wh40k-war-zones') initWarZones();
}
