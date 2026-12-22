// Presentation fields only. Source titles and dates remain available for citations and search.
const stories = require('./arknightsStories.json');
const terra = require('../editorial/arknights-titles.json');
const sixth = require('../editorial/ff14-titles.json');

const previousTitles = require('../editorial/previous-titles.json');
const links = require('../editorial/ff14-reading.cjs');
const articles = require('../editorial/ff14-articles.cjs');
const passages = require('../editorial/arknights-passages.cjs');
const histories = require('../editorial/wh40k-readings.cjs');

const copy = Object.fromEntries(Object.entries(terra).map(([id, readingTitle]) => [id, { readingTitle }]));
for (const { steps } of stories) {
  for (const { eventId, title } of steps) copy[eventId] = { readingTitle: title };
}
for (const [id, readingTitle] of Object.entries(sixth)) copy[id] = { readingTitle };
// Keep links copied under earlier headings searchable without duplicating records.
for (const [id, previousTitle] of Object.entries(previousTitles)) {
  (copy[id] ||= {}).previousTitle = previousTitle;
}
for (const [id, edition] of Object.entries({ ...articles, ...passages, ...histories })) {
  copy[id] = { ...copy[id], ...edition };
}
for (const [from, eventId, label] of links) {
  const entry = copy[from] ||= {};
  (entry.furtherReading ||= []).push({ eventId, label });
}
copy['ff14-201'].readingNote = '芬戴尔村被毁的年份有两种记载。《第六星历年表》将这件事记在1557年，附注中说英文版《艾欧泽亚百科全书》记作1562年。';

// docs/prts_timeline.md, 1097: the ranges 2–4 and 5–6 refer to months.
for (const id of ['evt-543', 'evt-544', 'evt-545', 'evt-548', 'evt-549']) {
  copy[id] = {
    ...copy[id],
    readingDate: ['evt-548', 'evt-549'].includes(id) ? '泰拉历 1097 年 5–6 月' : '泰拉历 1097 年 2–4 月',
    readingNote: '原记录把月份区间写成了年份。此处按泰拉历 1097 年年表校订。',
  };
}
// A single event can be told in several chapters, archives or stage scripts.
const works = require('../editorial/arknights-works.json');
for (const group of Object.values(works)) {
  for (const [name, ids] of Object.entries(group)) {
    for (const id of ids) {
      const entry = copy[id] ||= {};
      (entry.sourceWorks ||= []).push(name);
    }
  }
}
module.exports = copy;
