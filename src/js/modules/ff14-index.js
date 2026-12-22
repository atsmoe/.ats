import { createReaderSettings, READER_PREFERENCE_KEY } from './reader-preferences.js';
import { fold } from './ff14-name.js';

// The directory is usable as ordinary disclosure lists without JavaScript.
export function initFf14Index() {
  const form = document.getElementById('ff-lookup');
  const input = form.elements.q;
  const local = form.elements.local;
  const categories = form.elements.category;
  const status = document.getElementById('ff-index-status');
  const fulltext = document.getElementById('ff-index-fulltext');
  let storage;
  try { storage = localStorage; } catch { /* the index works without stored preferences */ }
  const settings = createReaderSettings(storage);
  const shelves = [...document.querySelectorAll('.ff-index-shelf')].map(shelf => {
    const heading = shelf.querySelector('h2');
    const category = heading.firstChild.textContent.trim();
    const groups = [...shelf.querySelectorAll('.ff-index-groups > details')].map(group => {
      const title = group.querySelector('summary').firstChild.textContent;
      const rows = [...group.querySelectorAll('li')].map(row => ({
        row, brief: row.querySelector('.ff-brief'),
        name: fold(row.querySelector('strong').textContent), alias: fold(row.dataset.aliases || ''),
        linked: Boolean(row.querySelector('.ff-index-read')),
        keywords: fold([category, title, row.querySelector('strong').textContent, row.dataset.aliases || ''].join('|')),
      }));
      return { group, rows, count: group.querySelector('small'), expanded: group.open };
    });
    return { shelf, category, groups, count: heading.querySelector('small') };
  });

  function filter() {
    const query = input.value.trim();
    const terms = query.split(/\s+/u).map(fold).filter(Boolean);
    const exact = fold(query);
    const reveal = settings.preferences().spoilers !== 'titles';
    let total = 0;
    for (const { shelf, category, groups, count } of shelves) {
      const included = !categories.value || categories.value === category;
      let matches = 0;
      for (const { group, rows, count: counter, expanded } of groups) {
        let hits = 0;
        for (const { row, linked, keywords, brief, name, alias } of rows) {
          const visible = included && (!local.checked || linked) && terms.every(term => keywords.includes(term));
          row.hidden = !visible;
          if (brief) brief.open = visible && reveal && (exact === name || (alias && exact === alias));
          if (visible) hits++;
        }
        group.hidden = !hits;
        group.open = hits > 0 && (terms.length > 0 || (matches === 0 && (expanded || !!categories.value || local.checked)));
        counter.textContent = hits;
        matches += hits;
      }
      shelf.hidden = !matches;
      count.textContent = matches;
      total += matches;
    }
    status.textContent = total ? '共 ' + total + ' 个题名' : '没找到题名。试试清除筛选，或查编年全文。';
    const search = new URL(fulltext.href);
    if (query) search.searchParams.set('q', query);
    else search.searchParams.delete('q');
    fulltext.href = search.href;
  }

  function restore() {
    const params = new URLSearchParams(location.search);
    input.value = (params.get('q') || '').slice(0, input.maxLength);
    const selected = [...categories].find(option => option.value === params.get('category'));
    (selected || categories[0]).checked = true;
    local.checked = params.get('local') === '1';
    filter();
  }

  function update() {
    filter();
    const next = new URL(location.href);
    for (const [key, value] of Object.entries({ q: input.value.trim(), category: categories.value, local: local.checked ? '1' : '' })) {
      if (value) next.searchParams.set(key, value);
      else next.searchParams.delete(key);
    }
    next.hash = '';
    if (location.href !== next.href) history.replaceState(history.state, '', next);
  }

  function syncPreferences() {
    const previous = settings.preferences().spoilers;
    settings.reloadPreferences();
    if (previous !== settings.preferences().spoilers) filter();
  }

  window.addEventListener('storage', event => {
    if (event.key === null || event.key === READER_PREFERENCE_KEY) syncPreferences();
  });
  window.addEventListener('pageshow', event => { if (event.persisted) syncPreferences(); });
  restore();
  form.hidden = false;
  form.addEventListener('input', event => {
    if (!event.isComposing) update();
  });
  input.addEventListener('compositionend', update);
  form.addEventListener('submit', event => {
    event.preventDefault();
    update();
  });
  form.addEventListener('reset', event => {
    event.preventDefault();
    input.value = '';
    categories[0].checked = true;
    local.checked = false;
    update();
    input.focus();
  });
  window.addEventListener('popstate', restore);
}
