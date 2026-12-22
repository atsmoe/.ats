import { clearPassage, locationPassage, passageCursor, readingParagraph } from './ff14-passage.js';
import { formatFf14Prose } from './ff14-prose.js';
import { createChapterIndicator } from './reader-directory.js';
import { createReaderProgressStore } from './reader-progress.js';
import { initReaderTools } from './reader-tools.js';

const STORAGE_KEY = 'ats.ff14.reader.progress.v1';
const LONG_TEXT_LIMIT = 1100;

function findBranch(branches, branchId) {
  for (const branch of branches || []) {
    if (branch.id === branchId) return branch;
    const nested = findBranch(branch.subBranches, branchId);
    if (nested) return nested;
  }
  return null;
}

function indexRecords(branches, records = new Map()) {
  for (const branch of branches || []) {
    for (const era of branch.eras || []) {
      for (const record of era.events || []) {
        records.set(record.id, record.readingTitle ? { ...record, title: record.readingTitle } : record);
      }
    }
    for (const child of branch.subBranches || []) indexRecords([child], records);
  }
  return records;
}

export function splitLongText(text, limit = LONG_TEXT_LIMIT) {
  const value = String(text || '');
  if (value.length <= limit) return value ? [value] : [];
  const chunks = [];
  let start = 0;
  while (start < value.length) {
    let end = Math.min(start + limit, value.length);
    if (end < value.length) {
      const floor = start + Math.floor(limit * 0.55);
      const candidates = [
        value.lastIndexOf('\n\n', end - 1),
        value.lastIndexOf('。', end - 1),
        value.lastIndexOf('！', end - 1),
        value.lastIndexOf('？', end - 1),
      ].filter(index => index >= floor);
      if (candidates.length) end = Math.max(...candidates) + 1;
    }
    chunks.push(value.slice(start, end));
    start = end;
  }
  return chunks;
}

export function createProgressStore(storage) {
  return createReaderProgressStore(storage, STORAGE_KEY);
}

export function createCrossWorldHistoryState(origin, currentState = {}) {
  return {
    originEntry: { ...currentState, ff14ReaderSnapshot: origin },
    targetEntry: { ff14ReaderReturn: origin },
  };
}

export function buildReaderModel(timelineData, chapterMap) {
  const records = indexRecords(timelineData?.branches || []);
  const chapters = (chapterMap?.chapters || []).map(chapter => ({
    ...chapter,
    events: chapter.eventIds.map(eventId => {
      const record = records.get(eventId);
      if (!record) throw new Error(`FFXIV reader chapter references missing record ${eventId}`);
      return record;
    }),
  }));
  return {
    roots: (timelineData?.branches || []).map(branch => ({ id: branch.id, name: branch.name })),
    chapters,
    chapterByEventId: new Map(chapters.flatMap(chapter => (
      chapter.eventIds.map(eventId => [eventId, chapter])
    ))),
    records,
  };
}

function appendTextElement(parent, tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  element.textContent = text || '';
  parent.appendChild(element);
  return element;
}

function renderSources(container, record) {
  appendTextElement(container, 'h3', null, '来源');
  const sources = [...(record.sources || []), ...Object.entries(record.readingNotes || {}).map(([number, note]) =>
    ({ title: `注 ${number} · ${note.title}`, url: note.url }))];
  if (!sources.length) {
    appendTextElement(container, 'p', 'ff-reader-empty', record.sourceStatus || '此记录未附独立来源链接。');
    return;
  }
  for (const source of sources) {
    const link = document.createElement(source.url ? 'a' : 'span');
    link.className = 'ff-reader-source';
    link.textContent = source.title || source.label || source.text || source.url || '来源记录';
    if (source.url) {
      link.href = source.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    container.appendChild(link);
  }
}

function renderContext(panel, record, chapter) {
  panel.innerHTML = '';
  appendTextElement(panel, 'p', 'ff-reader-context-kicker', chapter.branchName);
  appendTextElement(panel, 'h2', null, record.title);
  if (chapter.eraId === 'sixth-astral-era') {
    appendTextElement(panel, 'p', null, record.dateDisplay);
  }
  if (record.location) {
    appendTextElement(panel, 'h3', null, '地点');
    appendTextElement(panel, 'p', null, record.location);
  }
  if (record.characters?.length) {
    appendTextElement(panel, 'h3', null, '人物');
    appendTextElement(panel, 'p', null, record.characters.join('、'));
  }
  if (record.images?.length) {
    const gallery = document.createElement('div');
    gallery.className = 'ff-reader-context-images';
    record.images.forEach((image, index) => {
      const img = document.createElement('img');
      img.src = image.src;
      img.alt = image.alt || record.title;
      img.loading = index ? 'lazy' : 'eager';
      img.decoding = 'async';
      if (image.width) img.width = image.width;
      if (image.height) img.height = image.height;
      gallery.appendChild(img);
    });
    panel.appendChild(gallery);
  }
  renderSources(panel, record);
}

function appendParagraph(prose, text, record) {
  const p = appendTextElement(prose, 'p', null, '');
  for (const part of text.split(/(〔注\d+〕)/)) {
    const number = part.match(/^〔注(\d+)〕$/)?.[1];
    const note = record.readingNotes?.[number];
    if (!note) {
      p.append(part);
      continue;
    }
    const button = appendTextElement(p, 'button', 'ff-footnote', '注' + number);
    button.type = 'button';
    button.setAttribute('aria-label', '注 ' + number + ' · ' + note.title);
    button.setAttribute('aria-expanded', 'false');
    const aside = document.createElement('aside');
    aside.className = 'ff-annotation';
    aside.id = record.id + '-note-' + number;
    aside.hidden = true;
    button.setAttribute('aria-controls', aside.id);
    const label = appendTextElement(aside, note.url ? 'a' : 'strong', null, note.title + (note.url ? ' ↗' : ''));
    if (note.url) {
      label.href = note.url;
      label.target = '_blank';
      label.rel = 'noopener noreferrer';
    }
    if (note.text) appendTextElement(aside, 'p', null, note.text);
    prose.appendChild(aside);
  }
}

function renderEvent(record, chapter) {
  const article = document.createElement('article');
  article.className = 'ff-reader-event';
  article.id = record.id;
  article.dataset.eventId = record.id;
  article.tabIndex = -1;
  const heading = document.createElement('div');
  heading.className = 'ff-reader-inscription';
  appendTextElement(heading, 'p', 'ff-reader-event-date', record.dateDisplay);
  const label = record.images?.length ? `配图 ${record.images.length} · 注记与来源` : '注记与来源';
  const notes = appendTextElement(heading, 'button', 'ff-notes-toggle', label);
  notes.type = 'button';
  notes.setAttribute('aria-label', record.title + '的' + label);
  notes.setAttribute('aria-haspopup', 'dialog');
  article.append(heading);
  appendTextElement(article, 'h3', null, record.title);
  if (record.location || record.characters?.length) {
    appendTextElement(article, 'p', 'ff-reader-event-meta', [
      record.location,
      record.characters?.join('、'),
    ].filter(Boolean).join(' · '));
  }

  const { blocks, notes: sourceNotes } = formatFf14Prose(record);
  const prose = document.createElement('div');
  prose.className = 'ff-reader-prose';
  let headingDepth;
  for (const block of blocks) {
    if (block.type === 'heading') {
      headingDepth = Math.min(headingDepth ?? block.depth, block.depth);
      appendTextElement(prose, block.depth > headingDepth ? 'h5' : 'h4', null, block.text);
    } else {
      for (const text of splitLongText(block.text)) appendParagraph(prose, text, record);
    }
  }
  if (record.readingNote) appendTextElement(prose, 'p', 'ff-reader-copy-note', record.readingNote);
  if (sourceNotes.length) {
    const extra = document.createElement('details');
    extra.className = 'ff-reader-source-notes';
    appendTextElement(extra, 'summary', null, '原页目录与附注');
    for (const note of sourceNotes) appendTextElement(extra, 'p', null, note);
    prose.appendChild(extra);
  }
  article.appendChild(prose);

  const related = [...(record.crossRefs || []), ...(record.furtherReading || [])];
  if (related.length) {
    const refs = document.createElement('nav');
    refs.className = 'ff-reader-crossrefs';
    refs.setAttribute('aria-label', `${record.title}的相关记录`);
    for (const ref of related) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.readerTarget = ref.eventId || ref.id || '';
      button.textContent = ref.label || '前往关联记录';
      refs.appendChild(button);
    }
    article.appendChild(refs);
  }
  article.dataset.chapterId = chapter.id;
  return article;
}

export async function initFf14Reader({ timelineData }) {
  const root = document.getElementById('ff14-reader-root');
  const legacyTimeline = document.getElementById('tl-container');
  if (!root || !legacyTimeline) return null;

  const response = await fetch('./assets/data/ff14-chapters.json');
  if (!response.ok) throw new Error(`Unable to load FFXIV chapter map: ${response.status}`);
  const chapterMap = await response.json();
  const model = buildReaderModel(timelineData, chapterMap);
  let storage = null;
  try { storage = window.localStorage; } catch (_error) { /* storage can be denied */ }
  const progressStore = createProgressStore(storage);
  const listenerController = new AbortController();
  const { signal } = listenerController;
  let activeRootId = 'mainline';
  let activeEventId = null;
  let observer = null;
  let saveTimer = null;
  let navigationFrame = 0;
  let positionFrame = 0;
  let isPositioning = false;
  let navigationScrollY = null;
  let reflowCursor = null;
  let navigationToken = 0;
  let fallbackScrollFrame = 0;
  let isSwitchingBranch = false;

  legacyTimeline.hidden = true;
  document.getElementById('tl-branches').hidden = true;
  document.getElementById('tl-sub-branches').hidden = true;
  document.getElementById('era-nav').hidden = true;
  document.getElementById('back-to-top').hidden = true;
  root.hidden = false;
  root.innerHTML = `
    <div class="ff-reader-bar">
      <nav class="ff-reader-branches" aria-label="记录分支"></nav>
      <select class="ff-reader-jump" aria-label="跳转章节"></select>
      <button type="button" class="ff-focus-toggle" aria-pressed="false">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
          <path d="M12 7C9 5 5 4 2 5v13c3-1 7 0 10 2 3-2 7-3 10-2V5c-3-1-7 0-10 2v13"/>
        </svg>
        <span>静心阅读</span>
      </button>
      <div class="ff-reader-tools"></div>
    </div>
    <dialog class="ff-notes" aria-label="记录注记与来源">
      <form method="dialog"><button type="submit" autofocus>关闭 ×</button></form>
      <div class="ff-notes-body"></div>
    </dialog>
    <div class="ff-reader-return" hidden><button type="button">← 返回原记录</button></div>
    <div class="ff-reader-progress" role="progressbar" aria-label="章节进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></div>
    <div class="ff-reader-layout">
      <nav class="ff-reader-directory" aria-label="章节目录"></nav>
      <div class="ff-reader-manuscript" id="ff-reader-manuscript" role="region" aria-label="章节正文" tabindex="-1"></div>
      <aside class="ff-reader-context" aria-label="当前记录信息" aria-live="polite"></aside>
    </div>
  `;
  const branchNav = root.querySelector('.ff-reader-branches');
  const directory = root.querySelector('.ff-reader-directory');
  const indicator = createChapterIndicator(directory, signal, 'active');
  const chapterButtons = new Map();
  const chapterJump = root.querySelector('.ff-reader-jump');
  chapterJump.addEventListener('change', () => goToEvent(chapterJump.value, { focus: true }), { signal });
  const manuscript = root.querySelector('.ff-reader-manuscript');
  const context = root.querySelector('.ff-reader-context');
  const progress = root.querySelector('.ff-reader-progress');
  const progressBar = root.querySelector('.ff-reader-progress span');
  const returnBar = root.querySelector('.ff-reader-return');
  const readingTools = initReaderTools({
    host: root.querySelector('.ff-reader-tools'), content: manuscript, worldId: 'ff14',
    getCurrent: () => model.records.get(activeEventId),
    resolveRecord: id => model.records.get(id),
    navigate: id => goToEvent(id, { focus: true }),
    onReflow() {
      if (!activeEventId || isSwitchingBranch || window.scrollY === 0 || root.getBoundingClientRect().bottom <= 0) return;
      const cursor = manuscript.dataset.readerSpoilers === 'titles' ? null : reflowCursor;
      scrollToEvent(activeEventId, { updateHash: false, cursor });
    },
  });

  const toolPanel = root.querySelector('.reader-tools');
  const focusToggle = root.querySelector('.ff-focus-toggle');
  const notes = root.querySelector('.ff-notes');
  const notesBody = notes.querySelector('.ff-notes-body');
  listenToReadingMode();

  function listenToReadingMode() {
    focusToggle.addEventListener('click', () => {
      const target = document.getElementById(activeEventId);
      const cursor = readingCursor(target);
      const quiet = root.classList.toggle('ff-quiet');
      focusToggle.setAttribute('aria-pressed', String(quiet));
      focusToggle.querySelector('span').textContent = quiet ? '退出静心' : '静心阅读';
      // Keep the width change from sending the reader back to the start of a long record.
      if (target) scrollToEvent(target.id, { updateHash: false, cursor });
      if (!quiet) indicator.reveal();
    }, { signal });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented || event.repeat ||
          toolPanel.open || document.querySelector('dialog[open]') || !root.classList.contains('ff-quiet')) return;
      event.preventDefault();
      focusToggle.click();
      focusToggle.focus({ preventScroll: true });
    }, { signal });

    manuscript.addEventListener('click', event => {
      const button = event.target.closest('.ff-notes-toggle');
      if (!button) return;
      const id = button.closest('.ff-reader-event').id;
      renderContext(notesBody, model.records.get(id), model.chapterByEventId.get(id));
      notes.showModal();
      notes.scrollTop = 0;
    }, { signal });
    notes.addEventListener('close', () => notesBody.replaceChildren(), { signal });
    notes.addEventListener('click', event => {
      if (event.target !== notes) return;
      const rect = notes.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) notes.close();
    }, { signal });
  }

  document.addEventListener('pointerdown', event => {
    if (toolPanel.open && !toolPanel.contains(event.target)) toolPanel.open = false;
  }, { signal });
  toolPanel.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !toolPanel.open || event.defaultPrevented || event.isComposing) return;
    event.preventDefault();
    toolPanel.open = false;
    toolPanel.querySelector('summary').focus({ preventScroll: true });
  }, { signal });

  function chaptersFor(rootId) {
    return model.chapters.filter(chapter => chapter.rootBranchId === rootId);
  }

  function updateUrl(eventId, mode = 'replace', state = history.state) {
    const url = new URL(location.href);
    url.searchParams.delete('mention');
    url.searchParams.delete('paragraph');
    url.hash = eventId || '';
    const eventRootId = model.chapterByEventId.get(eventId)?.rootBranchId || activeRootId;
    const nextState = eventId
      ? {
        ...(state || {}),
        ff14ReaderSnapshot: { rootBranchId: eventRootId, eventId },
      }
      : state;
    history[`${mode}State`](nextState, '', `${url.pathname}${url.search}${url.hash}`);
  }

  function snapshot(link) {
    // Scrolling a long article's final link into view can activate its neighbour.
    const eventId = link.closest('.ff-reader-event')?.dataset.eventId || activeEventId;
    return eventId ? { rootBranchId: activeRootId, eventId } : null;
  }

  function saveProgress(rootId = activeRootId, eventId = activeEventId) {
    if (!rootId || !eventId) return;
    const chapter = model.chapterByEventId.get(eventId);
    const target = document.getElementById(eventId);
    const paragraph = readingParagraph(target, root.querySelector('.ff-reader-bar'));
    if (eventId === activeEventId && !isPositioning && window.scrollY !== navigationScrollY) {
      reflowCursor = readingCursor(target);
    }
    progressStore.write(rootId, { eventId, chapterId: chapter?.id || null, paragraph, updatedAt: Date.now() });
  }

  function setActiveRecord(recordElement, { syncUrl = true } = {}) {
    if (!recordElement) return;
    if (activeEventId !== recordElement.dataset.eventId) {
      reflowCursor = null;
      document.getElementById(activeEventId)?.classList.remove('is-reading');
      recordElement.classList.add('is-reading');
    }
    activeEventId = recordElement.dataset.eventId;
    readingTools.refresh();
    const chapter = model.chapterByEventId.get(activeEventId);
    const record = model.records.get(activeEventId);
    indicator.select(chapterButtons.get(chapter?.id));
    if (chapter && chapterJump.value !== chapter.eventIds[0]) chapterJump.value = chapter.eventIds[0];
    const branchChapters = chaptersFor(activeRootId);
    const chapterIndex = Math.max(0, branchChapters.findIndex(item => item.id === chapter?.id));
    const percentage = Math.round(((chapterIndex + 1) / Math.max(1, branchChapters.length)) * 100);
    progressBar.style.width = `${percentage}%`;
    progress.setAttribute('aria-valuenow', String(percentage));
    progress.setAttribute('aria-valuetext', `${chapterIndex + 1} / ${branchChapters.length} 章`);
    if (record && chapter) renderContext(context, record, chapter);
    clearTimeout(saveTimer);
    const rootId = activeRootId;
    const eventId = activeEventId;
    saveTimer = setTimeout(() => saveProgress(rootId, eventId), 120);
    if (syncUrl && !isSwitchingBranch && location.hash !== `#${encodeURIComponent(activeEventId)}`) {
      updateUrl(activeEventId);
    }
  }

  function observeRecords() {
    observer?.disconnect();
    if (typeof IntersectionObserver !== 'function') return;
    observer = new IntersectionObserver(entries => {
      if (isSwitchingBranch || isPositioning || window.scrollY === navigationScrollY) return;
      const visible = entries
        .filter(entry => entry.isIntersecting)
        .sort((a, b) => Math.abs(a.boundingClientRect.top - 150) - Math.abs(b.boundingClientRect.top - 150));
      if (visible[0]) setActiveRecord(visible[0].target);
    }, { rootMargin: '-12% 0px -68% 0px', threshold: [0, 0.01] });
    manuscript.querySelectorAll('.ff-reader-event').forEach(event => observer.observe(event));
  }

  function currentRecordFromViewport() {
    const marker = Math.min(220, window.innerHeight * 0.3);
    const records = [...manuscript.querySelectorAll('.ff-reader-event')]
      .filter(node => node.getClientRects().length > 0);
    let current = records[0];
    for (const record of records) {
      if (record.getBoundingClientRect().top <= marker) current = record;
      else break;
    }
    return current;
  }

  function onFallbackScroll() {
    if (fallbackScrollFrame || isSwitchingBranch || isPositioning) return;
    fallbackScrollFrame = requestAnimationFrame(() => {
      fallbackScrollFrame = 0;
      if (isPositioning || window.scrollY === navigationScrollY) return;
      setActiveRecord(currentRecordFromViewport());
    });
  }

  function readingCursor(target) {
    if (!target) return null;
    const line = root.querySelector('.ff-reader-bar').getBoundingClientRect().bottom + 26;
    const bounds = target.getBoundingClientRect();
    if (bounds.top >= line || bounds.bottom <= line) return null;
    const left = bounds.left + bounds.width / 2;
    const pos = document.caretPositionFromPoint?.(left, line);
    const range = pos ? document.createRange() : document.caretRangeFromPoint?.(left, line);
    if (pos) range.setStart(pos.offsetNode, pos.offset);
    // The caret on an empty line can have a zero rectangle. Keep the next
    // glyph in the same place, including the gap between paragraphs.
    const text = range?.startContainer;
    if (text?.nodeType === Node.TEXT_NODE && text.length && target.contains(text)) {
      let i = range.startOffset;
      while (i < text.length && !text.data[i].trim()) i++;
      if (i === text.length) i = text.data.trimEnd().length - 1;
      if (i >= 0) {
        range.setStart(text, i);
        range.setEnd(text, i + 1);
      }
    }
    const anchor = range && target.contains(text) && range.getBoundingClientRect().height ? range : target;
    return { anchor, offset: anchor.getBoundingClientRect().top - line };
  }

  function scrollToEvent(eventId, { focus = false, updateHash = true, cursor = null, passage = null } = {}) {
    const target = document.getElementById(eventId);
    if (!target) return false;
    if (!cursor) {
      clearPassage(manuscript);
      cursor = passageCursor(target, passage);
    }
    if (positionFrame) cancelAnimationFrame(positionFrame);
    isPositioning = true;
    const align = () => {
      target.scrollIntoView({ block: 'start', behavior: 'instant' });
      if (cursor) {
        const top = root.querySelector('.ff-reader-bar').getBoundingClientRect().bottom + 26;
        window.scrollBy({ top: cursor.anchor.getBoundingClientRect().top - top - cursor.offset, behavior: 'instant' });
      }
      navigationScrollY = window.scrollY;
    };
    align();
    setActiveRecord(target, { syncUrl: updateHash });
    reflowCursor = cursor;
    if (focus) target.focus({ preventScroll: true });
    // A chapter and the entries inside it are independently lazy. Moving
    // backwards can lay out the previous long entry one frame later.
    let remaining = 2;
    const settle = () => {
      if (target.isConnected) align();
      if (--remaining && target.isConnected) {
        positionFrame = requestAnimationFrame(settle);
        return;
      }
      positionFrame = 0;
      isPositioning = false;
    };
    positionFrame = requestAnimationFrame(settle);
    return true;
  }

  function renderDirectory(chapters) {
    directory.replaceChildren();
    chapterButtons.clear();
    chapterJump.replaceChildren();
    const grouped = new Map();
    for (const chapter of chapters) {
      const key = `${chapter.branchName}\u0000${chapter.eraTitle}`;
      if (!grouped.has(key)) grouped.set(key, { branchName: chapter.branchName, eraTitle: chapter.eraTitle, chapters: [] });
      grouped.get(key).chapters.push(chapter);
    }
    for (const group of grouped.values()) {
      const options = document.createElement('optgroup');
      options.label = group.eraTitle;
      chapterJump.append(options);
      const section = document.createElement('section');
      appendTextElement(section, 'p', 'ff-reader-directory-world', group.branchName);
      appendTextElement(section, 'h2', null, group.eraTitle);
      for (const chapter of group.chapters) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.readerChapter = chapter.id;
        chapterButtons.set(chapter.id, button);
        options.append(new Option(chapter.title, chapter.eventIds[0]));
        const keyCount = chapter.keyEventIds.length;
        button.innerHTML = `<span></span><small>${chapter.eventIds.length} 则${keyCount ? ` · ${keyCount} 个关键节点` : ''}</small>`;
        button.querySelector('span').textContent = chapter.title;
        section.appendChild(button);
        if (keyCount) {
          const keyList = document.createElement('ul');
          keyList.className = 'ff-reader-key-events';
          for (const eventId of chapter.keyEventIds) {
            const item = document.createElement('li');
            const keyButton = document.createElement('button');
            keyButton.type = 'button';
            keyButton.dataset.readerEvent = eventId;
            keyButton.textContent = model.records.get(eventId)?.title || eventId;
            item.appendChild(keyButton);
            keyList.appendChild(item);
          }
          section.appendChild(keyList);
        }
      }
      directory.appendChild(section);
    }
  }

  function renderManuscript(chapters) {
    manuscript.innerHTML = '';
    const fragment = document.createDocumentFragment();
    for (const chapter of chapters) {
      const section = document.createElement('section');
      section.className = 'ff-reader-chapter';
      section.id = `chapter-${chapter.id}`;
      section.dataset.chapterId = chapter.id;
      const header = document.createElement('header');
      appendTextElement(header, 'p', 'ff-reader-chapter-range', chapter.versionRange || chapter.eraTitle);
      appendTextElement(header, 'h2', null, chapter.title);
      const introduction = chapter.introduction || chapter.summary;
      if (introduction) appendTextElement(header, 'p', 'ff-reader-chapter-summary', introduction);
      section.appendChild(header);
      for (const event of chapter.events) section.appendChild(renderEvent(event, chapter));
      const footer = document.createElement('footer');
      footer.className = 'ff-reader-chapter-nav';
      const chapterIndex = chapters.indexOf(chapter);
      if (chapterIndex > 0) {
        const previous = document.createElement('button');
        previous.type = 'button';
        previous.dataset.readerChapter = chapters[chapterIndex - 1].id;
        previous.textContent = `← ${chapters[chapterIndex - 1].title}`;
        footer.appendChild(previous);
      }
      if (chapterIndex < chapters.length - 1) {
        const next = document.createElement('button');
        next.type = 'button';
        next.dataset.readerChapter = chapters[chapterIndex + 1].id;
        next.textContent = `${chapters[chapterIndex + 1].title} →`;
        footer.appendChild(next);
      }
      section.appendChild(footer);
      fragment.appendChild(section);
    }
    manuscript.appendChild(fragment);
  }

  function switchBranch(rootId, requestedEventId, {
    focus = false,
    updateHistory = true,
    historyMode = 'replace',
    historyState = history.state,
    passage = null,
  } = {}) {
    const previousRootId = activeRootId;
    const previousEventId = activeEventId;
    clearTimeout(saveTimer);
    saveTimer = null;
    saveProgress(previousRootId, previousEventId);
    navigationToken += 1;
    const token = navigationToken;
    if (navigationFrame) cancelAnimationFrame(navigationFrame);
    if (positionFrame) cancelAnimationFrame(positionFrame);
    positionFrame = 0;
    isPositioning = false;
    isSwitchingBranch = true;
    activeRootId = rootId;
    activeEventId = null;
    const chapters = chaptersFor(rootId);
    renderDirectory(chapters);
    renderManuscript(chapters);
    branchNav.querySelectorAll('button').forEach(button => {
      const active = button.dataset.readerBranch === rootId;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    observeRecords();
    const saved = progressStore.read(rootId);
    const stored = saved?.eventId;
    const belongsToBranch = eventId => model.chapterByEventId.get(eventId)?.rootBranchId === rootId;
    const eventId = [requestedEventId, stored, chapters[0]?.eventIds[0]].find(belongsToBranch);
    if (!requestedEventId && eventId === stored) passage = saved;
    navigationFrame = requestAnimationFrame(() => {
      navigationFrame = 0;
      if (token !== navigationToken || activeRootId !== rootId) return;
      if (!scrollToEvent(eventId, { focus, updateHash: false, passage })) {
        isSwitchingBranch = false;
        return;
      }
      if (updateHistory) updateUrl(eventId, historyMode, historyState);
      isSwitchingBranch = false;
    });
  }

  function goToEvent(eventId, options = {}) {
    const chapter = model.chapterByEventId.get(eventId);
    if (!chapter) return false;
    if (chapter.rootBranchId !== activeRootId) switchBranch(chapter.rootBranchId, eventId, options);
    else scrollToEvent(eventId, options);
    return true;
  }

  for (const branch of model.roots) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.readerBranch = branch.id;
    button.textContent = branch.name;
    button.setAttribute('aria-pressed', 'false');
    branchNav.appendChild(button);
  }

  branchNav.addEventListener('click', event => {
    const button = event.target.closest('[data-reader-branch]');
    if (!button || button.dataset.readerBranch === activeRootId) return;
    switchBranch(button.dataset.readerBranch, null, { focus: true, historyMode: 'push' });
  }, { signal });
  branchNav.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const buttons = [...branchNav.querySelectorAll('button')];
    let index = buttons.indexOf(document.activeElement);
    if (event.key === 'Home') index = 0;
    else if (event.key === 'End') index = buttons.length - 1;
    else index = (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
    event.preventDefault();
    buttons[index].click();
    buttons[index].focus();
  }, { signal });

  root.addEventListener('click', event => {
    const noteButton = event.target.closest('.ff-footnote');
    if (noteButton) {
      const note = document.getElementById(noteButton.getAttribute('aria-controls'));
      note.hidden = !note.hidden;
      noteButton.setAttribute('aria-expanded', String(!note.hidden));
      if (!note.hidden) note.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      return;
    }
    if (event.target.closest('.ff-passage-start')) {
      const id = event.target.closest('.ff-reader-event').id;
      updateUrl(id);
      scrollToEvent(id, { focus: true, updateHash: false });
      return;
    }
    const eventButton = event.target.closest('[data-reader-event]');
    if (eventButton) {
      scrollToEvent(eventButton.dataset.readerEvent, { focus: true });
      return;
    }
    const chapterButton = event.target.closest('[data-reader-chapter]');
    if (chapterButton) {
      const chapter = model.chapters.find(item => item.id === chapterButton.dataset.readerChapter);
      if (chapter) scrollToEvent(chapter.eventIds[0], { focus: true });
      return;
    }
    const crossRef = event.target.closest('[data-reader-target]');
    if (!crossRef) return;
    const origin = snapshot(crossRef);
    const crossState = createCrossWorldHistoryState(origin, history.state || {});
    if (origin) updateUrl(origin.eventId, 'replace', crossState.originEntry);
    const target = crossRef.dataset.readerTarget;
    updateUrl(target, 'push', crossState.targetEntry);
    returnBar.hidden = !origin;
    goToEvent(target, { focus: true, updateHash: false, updateHistory: false });
  }, { signal });

  returnBar.querySelector('button').addEventListener('click', () => history.back(), { signal });
  window.addEventListener('popstate', event => {
    const target = event.state?.ff14ReaderSnapshot?.eventId || location.hash.slice(1);
    returnBar.hidden = !event.state?.ff14ReaderReturn;
    if (target) goToEvent(target, { focus: true, updateHash: false, updateHistory: false, passage: locationPassage() });
    else switchBranch('mainline', null, { focus: true, updateHistory: false });
  }, { signal });

  window.addEventListener('scroll', () => {
    if (isPositioning || isSwitchingBranch || !activeEventId) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveProgress(), 220);
  }, { passive: true, signal });

  if (typeof IntersectionObserver !== 'function') {
    window.addEventListener('scroll', onFallbackScroll, { passive: true, signal });
  }

  // Lazy chapters change height as they are read. A saved pixel offset can
  // undo popstate's record alignment after the correct article has focus.
  const restoreScroll = history.scrollRestoration === 'auto';
  if (restoreScroll) history.scrollRestoration = 'manual';

  function destroy() {
    if (restoreScroll) history.scrollRestoration = 'auto';
    readingTools.destroy();
    clearTimeout(saveTimer);
    saveTimer = null;
    if (navigationFrame) cancelAnimationFrame(navigationFrame);
    if (positionFrame) cancelAnimationFrame(positionFrame);
    positionFrame = 0;
    navigationFrame = 0;
    if (fallbackScrollFrame) cancelAnimationFrame(fallbackScrollFrame);
    fallbackScrollFrame = 0;
    observer?.disconnect();
    observer = null;
    saveProgress();
    listenerController.abort();
  }

  window.addEventListener('pagehide', event => {
    if (event.persisted) saveProgress();
    else destroy();
  }, { signal });

  const hashEventId = location.hash.slice(1);
  const hashChapter = model.chapterByEventId.get(hashEventId);
  switchBranch(hashChapter?.rootBranchId || 'mainline', hashChapter ? hashEventId : null, {
    focus: Boolean(hashChapter),
    passage: hashChapter ? locationPassage() : null,
    updateHistory: false,
  });
  returnBar.hidden = !history.state?.ff14ReaderReturn;
  return { model, goToEvent, saveProgress, destroy };
}
