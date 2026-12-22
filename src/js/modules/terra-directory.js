import { normalize, terms, stageCodes } from './terra-search.cjs';
import { isMajorArknightsEvent } from './arknights-chronicle-model.js';

const BATCH = 32;

function entry(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

export function initTerraDirectory(directory, eras, chapters, titleFor, signal) {
  const chart = document.querySelector('.tl-cover-telemetry');
  const lookup = directory.querySelector('.ark-lookup');
  const field = document.getElementById('ark-lookup');
  const period = lookup.querySelector('.ark-era-select');
  const work = lookup.querySelector('.ark-work-select');
  const major = lookup.querySelector('input[type=checkbox]');
  const count = lookup.querySelector('.ark-count');
  const clear = lookup.querySelector('.ark-clear');
  const chapterList = document.getElementById('ark-chapter-list');
  const histories = directory.querySelectorAll('[data-history-place]');
  const matches = directory.querySelector('.ark-record-matches');
  const more = directory.querySelector('.ark-more-records');
  const bars = [...chart.querySelectorAll('[data-ark-era]')];
  const peak = Math.max(1, ...eras.map(era => era.events.length));
  const rows = chapters.flatMap(chapter => chapter.records.map(record => ({
    record,
    era: chapter.eraTitle,
    terms: terms(record, titleFor(record)),
    codes: stageCodes(record),
  })));
  const index = [...chapterList.children];
  const query = new URLSearchParams(location.search);
  field.value = (query.get('q') || '').slice(0, field.maxLength);
  work.value = query.get('work') || '';
  if (!work.value) work.value = '';
  period.value = query.get('era') || '';
  if (!period.value) period.value = '';
  major.checked = query.get('major') === '1';
  let results = [];
  let shown = 0;

  function appendPage() {
    const fragment = document.createDocumentFragment();
    for (const { record } of results.slice(shown, shown + BATCH)) {
      const link = document.createElement('a');
      link.href = '#' + record.id;
      link.dataset.arkReaderTarget = record.id;
      link.append(entry('time', record.dateDisplay || '时间待确认'), entry('strong', titleFor(record)),
        entry('span', record.location || record.characters?.slice(0, 2).join('、') || record.sourceWorks?.[0] || ''), entry('small', record.id));
      fragment.append(link);
    }
    const first = fragment.firstElementChild;
    shown += fragment.childElementCount;
    matches.append(fragment);
    more.hidden = shown >= results.length;
    if (!more.hidden) more.textContent = `再显示 ${Math.min(BATCH, results.length - shown)} 条`;
    return first;
  }

  const stages = new Set(rows.flatMap(row => row.codes));

  function update() {
    const words = normalize(field.value).split(/\s+/).filter(Boolean);
    const era = period.value ? eras[Number(period.value) - 1]?.title : '';
    const searching = words.length > 0 || major.checked || Boolean(work.value);
    for (const bar of bars) bar.setAttribute('aria-pressed', String(bar.dataset.arkEra === period.value));
    const selected = bars[Number(period.value) - 1];
    if (selected) {
      const port = selected.parentElement;
      const box = port.getBoundingClientRect();
      const button = selected.getBoundingClientRect();
      if (button.left < box.left || button.right > box.right) {
        port.scrollLeft += button.left - box.left - (port.clientWidth - button.width) / 2;
      }
    }
    results = rows.filter(row => (!era || row.era === era)
      && (!work.value || row.record.sourceWorks?.includes(work.value))
      && (!major.checked || isMajorArknightsEvent(row.record))
      && words.every(word => stages.has(word) ? row.codes.includes(word) : row.terms.includes(word)));
    let chapterCount = 0;
    index.forEach((item, i) => {
      item.hidden = Boolean(era && chapters[i].eraTitle !== era);
      if (!item.hidden) chapterCount++;
    });
    lookup.querySelector('h2').textContent = searching ? '检索结果' : '章节目录';
    count.textContent = results.length
      ? (searching ? `匹配 ${results.length} 条记录` : `${chapterCount} 个章节 · ${results.length} 条记录`)
      : '未找到记录，换个关键词或重置筛选。';
    for (const history of histories) {
      history.hidden = Boolean(era || work.value || major.checked) || field.value.trim() !== history.dataset.historyPlace;
    }
    chapterList.hidden = searching;
    matches.hidden = !searching;
    matches.replaceChildren();
    shown = 0;
    more.hidden = true;
    if (searching) appendPage();
    clear.disabled = !searching && !era;
    const url = new URL(location.href);
    for (const [key, value] of [['q', field.value.trim()], ['work', work.value], ['era', period.value], ['major', major.checked ? '1' : '']]) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (url.href !== location.href) history.replaceState(history.state, '', url);
  }

  for (const bar of bars) {
    const era = eras[Number(bar.dataset.arkEra) - 1];
    bar.style.setProperty('--height', `${era.events.length / peak * 100}%`);
    bar.addEventListener('click', () => {
      period.value = period.value === bar.dataset.arkEra ? '' : bar.dataset.arkEra;
      update();
    }, { signal });
  }
  work.addEventListener('change', update, { signal });
  period.addEventListener('change', update, { signal });
  major.addEventListener('change', update, { signal });
  field.addEventListener('compositionend', update, { signal });
  field.addEventListener('input', event => { if (!event.isComposing) update(); }, { signal });
  field.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing) matches.firstElementChild?.focus();
  }, { signal });
  clear.addEventListener('click', () => {
    work.value = period.value = field.value = '';
    major.checked = false;
    update();
    field.focus({ preventScroll: true });
  }, { signal });
  more.addEventListener('click', () => appendPage()?.focus(), { signal });
  lookup.hidden = chart.hidden = false;
  update();
  if ((field.value || work.value) && !location.hash && performance.getEntriesByType('navigation')[0]?.type === 'navigate') {
    directory.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
}

// Preview a date on input and only change the saved record when committed.
export function initTerraTrack(host, navigate, titleFor, signal) {
  const previous = entry('button', '←');
  const next = entry('button', '→');
  previous.type = next.type = 'button';
  previous.setAttribute('aria-label', '上一条记录');
  next.setAttribute('aria-label', '下一条记录');
  const control = entry('label', '');
  const rail = document.createElement('input');
  rail.type = 'range';
  rail.min = '0';
  rail.step = '1';
  rail.setAttribute('aria-label', '本章记录定位');
  const preview = entry('span', '');
  control.append(preview, rail);
  host.replaceChildren(previous, control, next);
  let chapter;
  let active;

  function show(index) {
    const record = chapter.records[index];
    const label = `${index + 1} / ${chapter.records.length}　${record.dateDisplay || ''} · ${titleFor(record)}`;
    preview.textContent = label;
    preview.title = label;
    rail.setAttribute('aria-valuetext', label);
    control.style.setProperty('--point', `${index / Math.max(1, chapter.records.length - 1) * 100}%`);
  }

  rail.addEventListener('input', () => show(rail.valueAsNumber), { signal });
  rail.addEventListener('change', () => navigate(chapter.records[rail.valueAsNumber].id), { signal });
  previous.addEventListener('click', () => navigate(chapter.records[active - 1].id), { signal });
  next.addEventListener('click', () => navigate(chapter.records[active + 1].id), { signal });
  return (current, index) => {
    chapter = current;
    active = index;
    const end = chapter.records.length - 1;
    rail.max = String(end);
    rail.value = String(index);
    rail.disabled = end === 0;
    previous.disabled = index === 0;
    next.disabled = index === end;
    show(index);
  };
}
