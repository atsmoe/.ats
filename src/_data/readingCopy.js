// Presentation fields only. Source titles and dates remain available for citations and search.
const stories = require('./arknightsStories.json');
const terra = require('../editorial/arknights-titles.json');
const sixth = require('../editorial/ff14-titles.json');

const previousTitles = require('../editorial/previous-titles.json');
const links = require('../editorial/ff14-reading.cjs');

const copy = Object.fromEntries(Object.entries(terra).map(([id, readingTitle]) => [id, { readingTitle }]));
for (const { steps } of stories) {
  for (const { eventId, title } of steps) copy[eventId] = { readingTitle: title };
}
for (const [id, readingTitle] of Object.entries(sixth)) copy[id] = { readingTitle };
// Keep links copied under earlier headings searchable without duplicating records.
for (const [id, previousTitle] of Object.entries(previousTitles)) {
  (copy[id] ||= {}).previousTitle = previousTitle;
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
// The imported 黑玫瑰 entry is an outline. Link to the three existing accounts
// separately from any original cross-references.
copy['ff14-l-022'] = {
  readingIntro: '站方导读　加雷马帝国的秘密武器「黑玫瑰」能让生命体内的以太停止循环。原条目只剩目录。有关武器的调查、战场后果和来自异界的警告，分见下方三篇记录。',
  furtherReading: [
    { eventId: 'ff14-a-028', label: '调查经过 · 黑历史的欺瞒' },
    { eventId: 'ff14-a-029', label: '战场记录 · 第八灵灾叙事录' },
    { eventId: 'ff14-s1-011', label: '事前警告 · 来自异界的召唤' },
  ],
};
module.exports = copy;
