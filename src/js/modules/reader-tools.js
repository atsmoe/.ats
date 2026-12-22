import { createReadingStore, READER_DEFAULTS, READER_PREFERENCE_KEY } from './reader-preferences.js';
import { worldRecordHref } from './world-routing.js';
import { initRecordShare } from './record-share.js';
import { captureReadingListFocus } from './reading-list-focus.js';

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function initReaderTools({ host, content, worldId, getCurrent, resolveRecord, navigate, onReflow }) {
  let storage;
  try { storage = localStorage; } catch { /* reader stays usable without storage */ }
  const store = createReadingStore(storage, worldId);
  const controller = new AbortController();
  const { signal } = controller;
  const panel = element('details', 'reader-tools');
  panel.append(element('summary', '', '阅读设置与书签'));
  panel.append(element('p', 'reader-tools-help', '字号、行距、行宽与正文显示设置在当前浏览器的三个世界间共用。'));
  const fields = element('div', 'reader-tools-fields');
  const controls = new Map();
  for (const [key, label, choices] of [
    ['size', '正文字号', [['normal', '标准'], ['large', '较大'], ['larger', '大号']]],
    ['leading', '行距', [['normal', '标准'], ['relaxed', '宽松']]],
    ['width', '正文行宽', [['comfortable', '舒适'], ['wide', '宽幅']]],
    ['spoilers', '剧情正文', [['full', '显示正文'], ['titles', '收起正文']]],
  ]) {
    const wrapper = element('label', '', label);
    const select = element('select');
    select.setAttribute('aria-label', label);
    select.dataset.readerSetting = key;
    for (const [value, text] of choices) {
      const option = element('option', '', text);
      option.value = value;
      select.append(option);
    }
    wrapper.append(select);
    fields.append(wrapper);
    controls.set(key, select);
  }
  panel.append(fields);
  const currentRecord = element('p', 'reader-bookmark-current');
  currentRecord.id = `reader-bookmark-current-${worldId}`;
  const currentTitle = element('span');
  currentRecord.append(element('strong', '', '当前记录'), currentTitle);
  const actions = element('div', 'reader-bookmark-actions');
  const returnToRecord = element('button', 'reader-return-current', '回到当前记录');
  returnToRecord.type = 'button';
  returnToRecord.setAttribute('aria-describedby', currentRecord.id);
  const bookmark = element('button', '', '收藏当前记录');
  bookmark.type = 'button';
  bookmark.setAttribute('aria-describedby', currentRecord.id);
  const reset = element('button', '', '恢复默认');
  reset.type = 'button';
  actions.append(returnToRecord, bookmark, reset);
  const list = element('ul', 'reader-bookmarks');
  list.setAttribute('aria-label', '本世界的书签');
  const empty = element('p', 'reader-bookmarks-empty', '还没有书签。可收藏当前记录，稍后回来接着读。');
  const status = element('p', 'reader-tools-status');
  status.setAttribute('role', 'status');
  const filter = element('div', 'reader-bookmark-filter');
  const filterLabel = element('label', '', '查找书签');
  const filterInput = element('input');
  filterInput.type = 'search';
  filterInput.placeholder = '标题或日期';
  filterInput.autocomplete = 'off';
  filterInput.spellcheck = false;
  const clearFilter = element('button', '', '清空');
  clearFilter.type = 'button';
  clearFilter.setAttribute('aria-label', '清空书签查找');
  const filterStatus = element('p', 'reader-bookmark-filter-status');
  filterStatus.setAttribute('role', 'status');
  filterLabel.append(filterInput);
  filter.append(filterLabel, clearFilter, filterStatus);
  const normalize = text => text.normalize('NFKC').toLowerCase();
  let filterTerms = [];
  let composing = false;
  let unavailableBookmarks = 0;
  panel.append(currentRecord, actions, filter, empty, list, status);
  const share = initRecordShare({ actions, worldId, getRecord: getCurrent, signal });
  host.prepend(panel);
  content.dataset.readingContent = '';

  // Reflow can move a late record by thousands of pixels. The reader knows
  // what to anchor. Ignore height-only changes such as a phone's address bar.
  let viewportWidth = window.innerWidth;
  if (onReflow) window.addEventListener('resize', () => {
    if (window.innerWidth === viewportWidth) return;
    viewportWidth = window.innerWidth;
    onReflow();
  }, { signal });

  function apply() {
    const preferences = store.preferences();
    let changed = false;
    for (const [key, select] of controls) {
      select.value = preferences[key];
      const attribute = `data-reader-${key}`;
      const previous = content.getAttribute(attribute);
      if (previous !== null && previous !== select.value) changed = true;
      content.setAttribute(attribute, select.value);
    }
    if (changed) onReflow?.();
  }
  function refresh() {
    share.refresh();
    const current = getCurrent();
    const saved = store.bookmarks();
    returnToRecord.disabled = !current;
    bookmark.disabled = !current;
    bookmark.textContent = saved.includes(current?.id) ? '取消当前书签' : '收藏当前记录';
    bookmark.setAttribute('aria-pressed', String(saved.includes(current?.id)));
    bookmark.title = current?.title || '请先选择一条记录';
    const title = current ? `${current.title} · ${current.dateDisplay || '日期未载'}` : '请先选择一条记录';
    if (currentTitle.textContent !== title) currentTitle.textContent = title;
  }
  function renderBookmarks() {
    const restoreFocus = captureReadingListFocus(list);
    const saved = store.bookmarks();
    list.replaceChildren();
    unavailableBookmarks = 0;
    for (const [index, id] of saved.entries()) {
      const record = resolveRecord(id);
      const title = record?.title || `暂时无法读取的书签 ${index + 1}`;
      const text = record ? `${record.title} · ${record.isEnding ? '集成战略结局' : record.dateDisplay || '日期未载'}` : title;
      if (!record) unavailableBookmarks++;
      if (!filterTerms.every(term => normalize(text).includes(term))) continue;
      const item = element('li');
      if (record) {
        const link = element('a', '', text);
        link.href = worldRecordHref({ worldId, eventId: id });
        link.dataset.readerBookmark = id;
        link.dataset.readingFocusKey = `bookmark:${id}`;
        item.append(link);
      } else {
        item.append(element('span', 'reader-bookmark-unavailable', title));
      }
      const remove = element('button', '', '移除');
      remove.type = 'button';
      remove.dataset.readerRemove = id;
      remove.dataset.readingFocusKey = `remove:${id}`;
      remove.setAttribute('aria-label', `移除书签：${title}`);
      item.append(remove);
      list.append(item);
    }
    empty.hidden = saved.length > 0;
    const filterHadFocus = filter.contains(document.activeElement);
    filter.hidden = !saved.length && !filterInput.value;
    clearFilter.disabled = !filterInput.value;
    filterStatus.textContent = !filterTerms.length ? '' : saved.length && !list.children.length
      ? '没有匹配的书签。试试其他关键词，或清空查找。'
      : `找到 ${list.children.length} / ${saved.length} 条书签。`;
    renderStatus();
    refresh();
    const fallback = bookmark.disabled ? panel.querySelector('summary') : bookmark;
    if (filter.hidden && filterHadFocus) fallback.focus();
    restoreFocus(filterTerms.length ? filterInput : fallback);
  }
  function renderStatus() {
    const unavailable = unavailableBookmarks ? `其中 ${unavailableBookmarks} 条暂时无法读取，已保留。` : '';
    status.textContent = store.available
      ? `书签 ${store.bookmarks().length}/30 · 仅保存在当前浏览器。${unavailable}标题本身也可能含剧透。`
      : '浏览器未允许保存；本次设置与书签在离页后可能丢失。';
  }
  function searchBookmarks() {
    filterTerms = normalize(filterInput.value).trim().split(/\s+/u).filter(Boolean);
    renderBookmarks();
    // Reveal matches within a constrained tools panel without scrolling the prose.
    if (!filter.hidden && filter.contains(document.activeElement) && panel.scrollHeight > panel.clientHeight) {
      panel.scrollTop += filter.getBoundingClientRect().top - panel.getBoundingClientRect().top - panel.clientTop;
    }
  }
  function resetFilter() {
    filterInput.value = '';
    filterInput.focus();
    searchBookmarks();
  }
  filterInput.addEventListener('compositionstart', () => { composing = true; }, { signal });
  filterInput.addEventListener('compositionend', () => { composing = false; searchBookmarks(); }, { signal });
  filterInput.addEventListener('input', event => {
    if (!composing && !event.isComposing) searchBookmarks();
  }, { signal });
  filterInput.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (composing || event.isComposing) { event.stopPropagation(); return; }
    if (!filterInput.value || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    event.stopPropagation();
    resetFilter();
  }, { signal });
  clearFilter.addEventListener('click', resetFilter, { signal });
  fields.addEventListener('change', event => {
    const key = event.target.dataset.readerSetting;
    if (controls.get(key) !== event.target) return;
    store.savePreferences({ [key]: event.target.value });
    apply();
    renderBookmarks();
  }, { signal });
  reset.addEventListener('click', () => { store.savePreferences(READER_DEFAULTS); apply(); renderBookmarks(); }, { signal });
  returnToRecord.addEventListener('click', () => {
    const record = getCurrent();
    if (!record) return;
    panel.open = false;
    navigate(record.id);
  }, { signal });
  bookmark.addEventListener('click', () => {
    const record = getCurrent();
    if (record && !store.setBookmark(record.id, bookmark.getAttribute('aria-pressed') !== 'true')) status.textContent = '最多保存 30 条书签，请先移除一条。';
    else renderBookmarks();
  }, { signal });
  list.addEventListener('click', event => {
    const remove = event.target.closest('[data-reader-remove]');
    if (remove) {
      store.setBookmark(remove.dataset.readerRemove, false);
      renderBookmarks();
      return;
    }
    const link = event.target.closest('[data-reader-bookmark]');
    if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    // Topic bookmarks belong to another page; preserve native navigation and its spoiler gate.
    if (new URL(link.href).pathname !== location.pathname) return;
    event.preventDefault();
    navigate(link.dataset.readerBookmark);
  }, { signal });
  window.addEventListener('storage', event => {
    if (event.storageArea !== storage) return;
    if (event.key === null || event.key === READER_PREFERENCE_KEY) {
      store.reloadPreferences();
      apply();
      renderStatus();
    }
    if (event.key === null || event.key === `ats.${worldId}.reader.bookmarks.v1`) {
      store.reloadBookmarks();
      renderBookmarks();
    }
  }, { signal });
  window.addEventListener('pageshow', event => {
    if (event.persisted) { store.reloadPreferences(); apply(); store.reloadBookmarks(); renderBookmarks(); }
  }, { signal });
  apply();
  renderBookmarks();
  return { refresh, destroy() { controller.abort(); panel.remove(); } };
}
