import { createReadingStore, READER_PREFERENCE_KEY } from './reader-preferences.js';
import { searchTerms, compactSearchExcerpt } from './archive-search-text.js';
import { queryGroups, aliasExplanation, recordMatch } from './archive-search-aliases.js';

const WORLD_IDS = ['all', 'arknights', 'wh40k', 'ff14'];
const PAGE_SIZE = 10;

function cleanQuery(value) {
  return String(value || '').normalize('NFC').trim().replace(/\s+/g, ' ').slice(0, 160);
}

function readLocation() {
  const params = new URLSearchParams(location.search);
  return {
    query: cleanQuery(params.get('q')),
    world: WORLD_IDS.includes(params.get('world')) ? params.get('world') : 'all',
  };
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Keep only text and highlighting from index excerpts. No attributes or other tags survive.
function appendExcerpt(parent, html) {
  const template = document.createElement('template');
  template.innerHTML = compactSearchExcerpt(html || '');
  function append(target, nodes) {
    for (const node of nodes) {
      if (node.nodeType === Node.TEXT_NODE) target.append(document.createTextNode(node.textContent));
      else if (node.nodeType === Node.ELEMENT_NODE) {
        if (node.tagName === 'MARK') target.append(element('mark', '', node.textContent));
        else append(target, node.childNodes);
      }
    }
  }
  append(parent, template.content.childNodes);
}

function resultCard(result, query) {
  const meta = result.meta || {};
  const item = element('li', 'search-result');
  item.dataset.world = meta.worldId;
  const header = element('div', 'search-result-meta');
  header.append(element('span', 'search-world-badge', meta.world));
  header.append(element('span', '', [meta.context, meta.date || meta.section].filter(Boolean).join(' · ')));
  item.append(header);
  if (meta.warning) item.append(element('p', 'search-result-warning', meta.warning));
  const title = element('h2');
  const link = element('a', 'search-result-link', meta.title);
  const url = new URL(result.url, location.href);
  if (url.origin !== location.origin || !['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Unexpected search destination');
  }
  link.href = url.href;
  title.append(link);
  const excerpt = element('p', 'search-excerpt');
  const { locations: matches, excerpt: matchedText } = recordMatch(meta.matchFields, query);
  const guideMatch = matches.includes('故事导读')
    || (matches.includes('标题') && !matches.includes('正文') && !matches.includes('原记录标题'));
  const passage = meta.storySummary && guideMatch ? meta.storySummary : matchedText;
  if (passage) appendTextExcerpt(excerpt, passage, query);
  else appendExcerpt(excerpt, result.excerpt);
  item.append(title, excerpt);
  const labels = matches.filter(label => label !== '原记录标题' || matches.length === 1);
  if (labels.length) item.append(element('p', 'search-match-location', `命中：${labels.join('、')}`));
  if (meta.dateNote) {
    const note = element('details', 'search-date-note');
    note.append(element('summary', '', '日期待复核'), element('p', '', meta.dateNote));
    item.append(note);
  }
  if (meta.worldId === 'arknights' && meta.storyTitle && /^[a-z][a-z0-9-]*$/.test(meta.storyId || '')) {
    const guide = element('div', 'search-story');
    const guideLink = element('a', 'search-story-link', `故事导读 · ${meta.storyTitle}`);
    guideLink.href = new URL(`./arknights-stories.html#${encodeURIComponent(meta.storyId)}`, location.href).href;
    guide.append(guideLink, element('span', '', `${meta.storyPosition} · ${meta.storyLabel}`));
    item.append(guide);
  }
  return item;
}

function appendTextExcerpt(parent, value, query) {
  const text = String(value);
  const folded = text.toLocaleLowerCase();
  const terms = queryGroups(query).flat().map(term => term.toLocaleLowerCase()).filter(Boolean);
  let cursor = 0;
  while (cursor < text.length) {
    const next = terms.map(term => ({ start: folded.indexOf(term, cursor), length: term.length }))
      .filter(match => match.start >= 0).sort((a, b) => a.start - b.start || b.length - a.length)[0];
    if (!next) {
      parent.append(document.createTextNode(text.slice(cursor)));
      break;
    }
    parent.append(document.createTextNode(text.slice(cursor, next.start)));
    parent.append(element('mark', '', text.slice(next.start, next.start + next.length)));
    cursor = next.start + next.length;
  }
}

function withTimeout(promise) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Search timed out')), 15000); }),
  ]).finally(() => clearTimeout(timer));
}

export function initArchiveSearch(root) {
  const form = root.querySelector('form');
  const input = root.querySelector('input[type="search"]');
  const worlds = root.querySelector('fieldset');
  const clear = root.querySelector('.search-clear');
  const status = root.querySelector('#search-status');
  const retry = root.querySelector('.search-retry');
  const discover = root.querySelector('.search-discover');
  const indexLink = root.querySelector('.search-index');
  const examples = [...discover.querySelectorAll('[data-search-scope]')];

  function showExamples(world) {
    for (const group of examples) group.hidden = group.dataset.searchScope !== world;
    return examples.find(group => !group.hidden)?.dataset.hint || '';
  }
  const section = root.querySelector('.search-results-section');
  const list = root.querySelector('.search-results');
  const more = root.querySelector('.search-more');
  const listeners = new AbortController();
  const on = (target, type, listener) => target.addEventListener(type, listener, { signal: listeners.signal });
  const hide = root.querySelector('#hide-excerpt');
  let storage;
  try { storage = localStorage; } catch { /* temporary preferences only */ }
  const settings = createReadingStore(storage);
  function syncVisibility() {
    settings.reloadPreferences();
    hide.checked = settings.preferences().spoilers === 'titles';
    root.classList.toggle('hide-excerpts', hide.checked);
  }
  hide.disabled = false;
  syncVisibility();
  on(hide, 'change', () => {
    const saved = settings.savePreferences({ spoilers: hide.checked ? 'titles' : 'full' });
    root.classList.toggle('hide-excerpts', hide.checked);
    if (!saved) root.querySelector('#search-spoilers').textContent = '当前浏览器无法保存偏好，此设置仅在本页生效。标题可能涉及剧透。';
  });
  on(window, 'storage', event => {
    if (event.storageArea === storage && (event.key === null || event.key === READER_PREFERENCE_KEY)) syncVisibility();
  });
  on(window, 'pageshow', event => { if (event.persisted) syncVisibility(); });
  let state = readLocation();
  let sequence = 0;
  let timer;
  let composing = false;
  let enginePromise;
  let attempts = 0;
  let results = [];
  let shown = 0;
  let loadingMore = false;
  let typingSession = false;

  async function engine() {
    if (!enginePromise) {
      const url = new URL('./pagefind/pagefind.js', location.href);
      if (attempts) url.searchParams.set('retry', String(attempts));
      enginePromise = import(url.href).then(module => module.createInstance({
        baseUrl: new URL('./', location.href).pathname,
        excerptLength: 36,
      }));
    }
    return enginePromise;
  }

  function releaseEngine() {
    enginePromise?.then(api => api.destroy()).catch(() => {});
    enginePromise = undefined;
  }

  function syncControls() {
    input.value = state.query;
    worlds.querySelector(`input[value="${state.world}"]`).checked = true;
    clear.hidden = !input.value;
  }

  function syncLocation(mode) {
    const url = new URL(location.href);
    if (state.query) url.searchParams.set('q', state.query);
    else url.searchParams.delete('q');
    if (state.world !== 'all') url.searchParams.set('world', state.world);
    else url.searchParams.delete('world');
    if (url.href !== location.href) history[mode === 'push' ? 'pushState' : 'replaceState'](null, '', url);
  }

  function invalidate() {
    clearTimeout(timer);
    sequence += 1;
    results = [];
    shown = 0;
    loadingMore = false;
    list.replaceChildren();
    section.hidden = true;
    more.hidden = true;
    more.disabled = false;
    retry.hidden = true;
    section.setAttribute('aria-busy', 'false');
    return sequence;
  }

  function showError(token) {
    if (token !== sequence) return;
    releaseEngine();
    attempts += 1;
    section.setAttribute('aria-busy', 'false');
    status.textContent = '检索暂时无法完成，请检查网络后重试。';
    retry.hidden = false;
    discover.hidden = shown > 0;
    more.disabled = false;
    loadingMore = false;
  }

  async function appendResults(token, focusFirst = false) {
    loadingMore = true;
    more.disabled = true;
    section.setAttribute('aria-busy', 'true');
    const batch = await withTimeout(Promise.all(results.slice(shown, shown + PAGE_SIZE).map(result => result.data())));
    if (token !== sequence) return;
    const fragment = document.createDocumentFragment();
    for (const result of batch) fragment.append(resultCard(result, state.query));
    const first = fragment.querySelector('a');
    list.append(fragment);
    shown += batch.length;
    section.hidden = false;
    section.setAttribute('aria-busy', 'false');
    more.hidden = shown >= results.length;
    more.disabled = false;
    loadingMore = false;
    const alias = aliasExplanation(state.query);
    status.textContent = `找到 ${results.length} 条记录 · 已显示 ${shown} 条${alias ? ` · 别称检索：${alias}` : ''}`;
    if (focusFirst) first?.focus({ preventScroll: true });
  }

  async function search(mode = 'replace') {
    const token = invalidate();
    state = { query: cleanQuery(input.value), world: worlds.querySelector(':checked').value };
    syncLocation(mode === 'typing' ? (typingSession ? 'replace' : 'push') : mode);
    typingSession = mode === 'typing';
    clear.hidden = !input.value;
    const hint = showExamples(state.world);
    indexLink.hidden = state.world !== 'ff14';
    indexLink.href = './ff14-index.html' + (state.query ? '?q=' + encodeURIComponent(state.query) : '');
    discover.hidden = Boolean(state.query);
    if (!state.query) {
      status.textContent = hint;
      return;
    }
    status.textContent = '正在检索档案…';
    try {
      const api = await withTimeout(engine());
      if (token !== sequence) return;
      const responses = await withTimeout(Promise.all(queryGroups(state.query).map(async group => {
        const alternatives = await Promise.all(group.map(value => api.search(searchTerms(value)[0], {
          filters: state.world === 'all' ? {} : { world: state.world },
        })));
        return { results: [...new Map(alternatives.flatMap(response => response.results).map(result => [result.id, result])).values()] };
      })));
      if (token !== sequence) return;
      const matches = responses.slice(1).map(response => new Set(response.results.map(result => result.id)));
      const hits = (responses[0]?.results || []).filter(result => matches.every(ids => ids.has(result.id)));
      if (hits.length > 1) {
        // A filter returns IDs without downloading every article's text.
        // Rank only the hits already in this world and keyword intersection.
        const exact = await withTimeout(api.search(null, { filters: { heading: state.query } })).catch(() => null);
        if (token !== sequence) return;
        if (exact?.results.length) {
          const ids = new Set(exact.results.map(result => result.id));
          hits.sort((a, b) => Number(ids.has(b.id)) - Number(ids.has(a.id)));
        }
      }
      results = hits;
      if (!results.length) {
        const suggestion = state.world === 'all'
          ? '试试更短的名字，或去掉一个关键词。'
          : '试试其他关键词，或切换到「全部世界」。';
        status.textContent = `没有找到与「${state.query}」相关的记录。${suggestion}`;
        discover.hidden = false;
        return;
      }
      await appendResults(token);
    } catch {
      showError(token);
    }
  }

  function schedule() {
    invalidate();
    clear.hidden = !input.value;
    status.textContent = cleanQuery(input.value) ? '等待检索…' : showExamples(state.world);
    discover.hidden = Boolean(cleanQuery(input.value));
    if (!composing) timer = setTimeout(() => search('typing'), 220);
  }

  on(input, 'input', schedule);
  on(input, 'blur', () => { typingSession = false; });
  on(input, 'compositionstart', () => { composing = true; invalidate(); });
  on(input, 'compositionend', () => { composing = false; schedule(); });
  on(form, 'submit', event => {
    event.preventDefault();
    if (!composing) search('push');
  });
  on(worlds, 'change', () => { if (!composing) search('push'); });
  on(clear, 'click', () => {
    input.value = '';
    search('push');
    input.focus();
  });
  on(retry, 'click', () => search());
  on(more, 'click', async () => {
    if (loadingMore) return;
    const token = sequence;
    try { await appendResults(token, true); } catch { showError(token); }
  });
  on(root, 'click', event => {
    const link = event.target.closest('[data-search-query]');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    input.value = link.dataset.searchQuery;
    search('push');
    input.focus();
  });
  on(window, 'popstate', () => {
    state = readLocation();
    syncControls();
    search();
  });

  syncControls();
  input.disabled = false;
  worlds.disabled = false;
  root.querySelector('[type="submit"]').disabled = false;
  search();

  return () => {
    listeners.abort();
    clearTimeout(timer);
    sequence += 1;
    releaseEngine();
  };
}
