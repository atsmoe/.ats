// Presentation fields only. Source titles and dates remain available for citations and search.
const stories = require('./arknightsStories.json');
const terra = require('../editorial/arknights-titles.json');
const sixth = require('../editorial/ff14-titles.json');

const notes = {
  'ff14-073': '教皇厅的决定分为两条，下一条接着讲受封者的名字。',
  'ff14-074': '接上条。瓦勒鲁瓦扬曾为营救一名牧羊人战死。',
  'ff14-076': '接上条。这里搜寻的是失踪的国王拉拉弗托三世。',
  'ff14-091': '下一条是这段动荡时期的称呼，持续年数缺失。',
  'ff14-092': '接上条。这个称呼说的是海盗团纷争、提督失去威信的时期。',
  'ff14-201': '末尾关于英文版年表的附注残缺，芬戴尔村被毁的年份待考。',
  'ff14-206': '退盟的缘由跨了两条记录。下一条从芬戴尔村的遭遇接着讲起。',
  'ff14-207': '开头接上条，讲述伊修加德退盟后联军面临的处境。',
};

const copy = Object.fromEntries(Object.entries(terra).map(([id, readingTitle]) => [id, { readingTitle }]));
for (const { steps } of stories) {
  for (const { eventId, title } of steps) copy[eventId] = { readingTitle: title };
}
for (const [id, readingTitle] of Object.entries(sixth)) {
  // Single digits in this imported table cannot establish the year. Keep the explicit 元年.
  copy[id] = { readingTitle };
  if (id !== 'ff14-049') copy[id].readingDate = '第六星历 · 年份待考';
  if (notes[id]) copy[id].readingNote = notes[id];
}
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
