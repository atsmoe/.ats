const blocks = '.ff-reader-prose > :is(p,h4,h5)';

// These names also occur in an earlier patronymic, a regnal name, or a fortress name.
const phrases = new Map([
  ['ff14-a-036/布鲁菲斯', '「布鲁菲斯」'],
  ['ff14-s1-003/加米艾尔', '名叫加米艾尔的委托人'],
  ['ff14-a-021/博兹雅', '进入博兹雅'],
]);

export function clearPassage(manuscript) {
  manuscript.querySelector('.ff-passage-start')?.remove();
  const mark = manuscript.querySelector('mark.ff-mention');
  if (!mark) return;
  const parent = mark.parentNode;
  mark.replaceWith(...mark.childNodes);
  parent.normalize();
}

export function passageCursor(target, passage) {
  if (!passage || target.closest('[data-reader-spoilers="titles"]')) return null;
  const name = passage.mention;
  if (!name && Number.isSafeInteger(passage.paragraph) && passage.paragraph > 0) {
    const anchor = target.querySelectorAll(blocks)[passage.paragraph - 1];
    return anchor ? { anchor, offset: 16 } : null;
  }
  if (!name || name.length > 120) return null;
  const phrase = phrases.get(target.id + '/' + name) || name;
  for (const block of target.querySelectorAll(blocks)) {
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const at = node.data.indexOf(phrase);
      if (at < 0) continue;
      const start = at + phrase.indexOf(name);
      const mark = document.createElement('mark');
      mark.className = 'ff-mention';
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, start + name.length);
      range.surroundContents(mark);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ff-passage-start';
      button.textContent = '从本篇开头读';
      block.after(button);
      return { anchor: mark, offset: Math.min(110, window.innerHeight * .12) };
    }
  }
  return null;
}

export function locationPassage() {
  const query = new URLSearchParams(location.search);
  return { mention: query.get('mention'), paragraph: Number(query.get('paragraph')) };
}

// Save a block rather than a scroll offset. Its height depends on type size,
// screen width and notes above it, all of which may change between visits.
export function readingParagraph(target, bar) {
  if (!target || target.closest('[data-reader-spoilers="titles"]')) return;
  const top = bar.getBoundingClientRect().bottom;
  const article = target.getBoundingClientRect();
  if (article.height < innerHeight || article.top >= top || article.bottom <= top) return;
  const mark = target.querySelector('.ff-mention');
  const markerY = mark?.getBoundingClientRect().top;
  const focus = markerY >= top && markerY < innerHeight ? mark.closest('p,h4,h5') : null;
  const line = top + Math.min(90, (innerHeight - top) * .18);
  const elements = [...target.querySelectorAll(blocks)];
  const index = focus ? elements.indexOf(focus) : elements.findIndex(el => el.getBoundingClientRect().bottom > line);
  if (index >= 0) return index + 1;
}
