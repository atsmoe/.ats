import { createReaderSettings, READER_PREFERENCE_KEY } from './reader-preferences.js';
import { searchTerms, compactSearchExcerpt } from './archive-search-text.js';
import { queryGroups, aliasExplanation, recordMatch } from './archive-search-aliases.js';

import { fold } from './ff14-name.js';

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

function resultCard(result, query, related = false) {
  const meta = result.meta || {};
  const item = related ? element('section', 'search-companion') : element('li', 'search-result');
  item.dataset.world = meta.worldId;
  const header = element('div', 'search-result-meta');
  header.append(element('span', 'search-world-badge', meta.world));
  header.append(element('span', '', [meta.context, meta.date || meta.section].filter(Boolean).join(' · ')));
  item.append(header);
  if (meta.warning) item.append(element('p', 'search-result-warning', meta.warning));
  const title = element('h2');
  const link = element('a', 'search-result-link', meta.caption || meta.title);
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
  const passage = meta.caution || (meta.storySummary && guideMatch ? meta.storySummary : matchedText);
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
  const indexLabel = indexLink.textContent;
  const shortcuts = root.querySelector('.search-direct');
  let titles;

  async function preview(token, query, world) {
    const groups = queryGroups(query);
    const keys = (groups.length === 1 ? groups[0] : [query]).map(value => value.normalize('NFKC').toLowerCase());
    try {
      titles ??= fetch('./pagefind/direct.json?v=' + document.body.dataset.version)
        .then(response => response.json());
      const { direct: rows, briefs } = await titles;
      if (token !== sequence) return;
      const keyName = fold(query);
      const brief = (world === 'all' || world === 'ff14') && briefs.find(name => fold(name) === keyName);
      if (brief) {
        indexLink.hidden = false;
        indexLink.textContent = brief + ' · 读星海简记 →';
      }
      if (shown) return brief;
      const direct = [], similar = [];
      for (const [scope, path, title, stages, previous, caption] of rows) {
        if (world !== 'all' && world !== scope) continue;
        const key = title.normalize('NFKC').toLowerCase();
        const old = previous.normalize('NFKC').toLowerCase();
        const exact = keys.some(q => q === key || q === old || stages?.includes(q));
        const label = caption?.normalize('NFKC').toLowerCase();
        if (!exact && !keys.some(q => key.includes(q) || label?.includes(q))) continue;
        const href = new URL(path, location.href);
        if (href.origin !== location.origin) continue;
        const link = element('a', '', (caption || title) + ' →');
        link.href = href.href;
        (exact ? direct : similar).push(link);
      }
      const links = (direct.length ? direct : similar).slice(0, 4);
      shortcuts.replaceChildren('直达', ...links);
      shortcuts.hidden = !links.length;
      return brief;
    } catch {
      titles = null; // The full index is independent and may still be available.
    }
  }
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
  const settings = createReaderSettings(storage);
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
    shortcuts.hidden = true;
    shortcuts.replaceChildren();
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
    const topic = state.query.trim();
    const related = batch.filter(r => r.meta?.topic === topic).sort((a,b) => a.meta.order - b.meta.order);
    if (related.length) {
      const card = resultCard(related[0], topic);
      for (const r of related.slice(1)) card.append(resultCard(r, topic, true));
      fragment.append(card);
    }
    for (const result of batch) {
      if (!related.includes(result)) fragment.append(resultCard(result, topic));
    }
    const first = fragment.querySelector('a');
    const selected = shortcuts.contains(document.activeElement) && document.activeElement.href;
    shortcuts.hidden = true;
    list.append(fragment);
    shown += batch.length;
    section.hidden = false;
    section.setAttribute('aria-busy', 'false');
    more.hidden = shown >= results.length;
    more.disabled = false;
    loadingMore = false;
    const alias = aliasExplanation(state.query);
    status.textContent = `找到 ${results.length} 条记录 · 已显示 ${shown} 条${alias ? ` · 别称检索：${alias}` : ''}`;
    if (selected) ([...list.querySelectorAll('a')].find(a => a.href === selected) || first)?.focus();
    if (focusFirst) first?.focus({ preventScroll: true });
  }

  async function search(mode = 'replace') {
    const token = invalidate();
    state = { query: cleanQuery(input.value), world: worlds.querySelector(':checked').value };
    syncLocation(mode === 'typing' ? (typingSession ? 'replace' : 'push') : mode);
    typingSession = mode === 'typing';
    clear.hidden = !input.value;
    const hint = showExamples(state.world);
    indexLink.textContent = indexLabel;
    indexLink.hidden = state.world !== 'ff14';
    indexLink.href = './ff14-index.html' + (state.query ? '?q=' + encodeURIComponent(state.query) : '');
    discover.hidden = Boolean(state.query);
    if (!state.query) {
      status.textContent = hint;
      return;
    }
    status.textContent = '正在检索档案…';
    const previewing = preview(token, state.query, state.world);
    try {
      const api = await withTimeout(engine());
      if (token !== sequence) return;
      const groups = queryGroups(state.query);
      const scope = state.world === 'all' ? {} : { world: state.world };
      // An exact title must survive punctuation gaps in the full-text tokenizer.
      const headings = groups.length === 1 ? groups[0] : [state.query.normalize('NFKC')];
      const exact = Promise.all(headings.map(heading =>
        api.search(null, { filters: { ...scope, heading } }).catch(() => null)));
      const responses = await withTimeout(Promise.all(groups.map(async group => {
        const alternatives = await Promise.all(group.map(async value => {
          if (/^[a-z0-9]+(?:-[a-z0-9]+)*-\d+$/i.test(value)) {
            const stage = await api.search(null, { filters: { ...scope, stage: value.toLowerCase() } });
            if (stage.results.length) return stage;
          }
          return api.search(searchTerms(value)[0], { filters: scope });
        }));
        return [...new Map(alternatives.flatMap(response => response.results).map(result => [result.id, result])).values()];
      })));
      if (token !== sequence) return;
      const matches = responses.slice(1).map(response => new Set(response.map(result => result.id)));
      const hits = (responses[0] || []).filter(result => matches.every(ids => ids.has(result.id)));
      const direct = (await withTimeout(exact)).flatMap(response => response?.results || []);
      if (token !== sequence) return;
      results = [...new Map([...direct, ...hits].map(result => [result.id, result])).values()];
      if (!results.length) {
        if (state.world === 'all') indexLink.hidden = false;
        const suggestion = state.world === 'all'
          ? '试试更短的名字，或去掉一个关键词。'
          : '试试其他关键词，或切换到「全部世界」。';
        status.textContent = `没有找到与「${state.query}」相关的编年或结局记录。${suggestion}`;
        discover.hidden = false;
        previewing.then(name => {
          if (name && token === sequence) {
            status.textContent = '星海索引收录了「' + name + '」的简记。';
            discover.hidden = true;
          }
        });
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
