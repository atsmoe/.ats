const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSearchRecords } = require('../scripts/build-search').loadSearchData();
const copy = require('../src/_data/readingCopy');
const storySteps = require('../src/_data/arknightsStories.json').flatMap(story => story.steps);
const terra = require('../src/editorial/arknights-titles.json');
const sixth = require('../src/editorial/ff14-titles.json');
const arkChapters = require('../src/editorial/arknights-chapters.json');
const ffChapters = require('../src/editorial/ff14-chapters.json');
const ffMap = require('../src/assets/data/ff14-chapters.json').chapters;
const worlds = ['arknights', 'ff14', 'wh40k'].map(id => require('../dist/data/' + id + '.json'));
const records = branches => branches.flatMap(branch => [
  ...(branch.eras || []).flatMap(era => era.events),
  ...records(branch.subBranches || []),
]);
const original = new Map(worlds.flatMap(({ world }) => {
  const data = require('../src/_data/' + world.id + '.json');
  return records(data.subEntities.flatMap(entity => entity.timeline?.branches || []));
}).map(record => [record.id, record]));
const published = new Map(worlds.flatMap(world => records(world.branches)).map(record => [record.id, record]));
const keyFor = ids => ids[0] + '..' + ids.at(-1);

test('editorial titles cover cut headings, have unique targets and keep the source intact', () => {
  const ids = [...Object.keys(terra), ...Object.keys(sixth), ...storySteps.map(step => step.eventId)];
  assert.equal(new Set(ids).size, ids.length);
  for (const id of Object.keys(copy)) {
    assert.ok(original.has(id), id);
    const source = original.get(id);
    const entry = published.get(id);
    for (const field of ['title', 'description', 'dateDisplay', 'sources', 'prtsSources']) {
      assert.deepEqual(entry[field], source[field], id + ' ' + field);
    }
    assert.equal(entry.readingDate, copy[id].readingDate, id);
    assert.equal(entry.readingNote, copy[id].readingNote, id);
    assert.equal(entry.readingTitle, copy[id].readingTitle, id);
    assert.equal(entry.previousTitle, copy[id].previousTitle, id);
  }
  for (const id of ids) {
    const title = published.get(id).readingTitle;
    assert.ok(title.trim() && title.length <= 32, id);
    assert.doesNotMatch(title, /(?:…|[，,、])$|[<>\n]/u, id);
  }
  for (const { id, title, description } of original.values()) {
    if (title.endsWith('…') || (id.startsWith('evt-') && title.length === 25 && description.length > 25)) {
      assert.ok(published.get(id).readingTitle, id);
    }
  }
});

test('Terra paragraph breaks are unambiguous and preserve each archived text verbatim', async () => {
  const { arknightsParagraphs } = await import('../src/js/modules/arknights-chronicle-model.js');
  const markers = require('../src/editorial/arknights-paragraphs.json');
  for (const [id, starts] of Object.entries(markers)) {
    const text = original.get(id).description;
    for (const start of starts) {
      assert.ok(text.includes(start), id);
      assert.equal(text.indexOf(start), text.lastIndexOf(start), id);
    }
    const offsets = published.get(id).readingBreaks;
    assert.deepEqual(offsets, starts.map(start => text.indexOf(start)), id);
    const parts = arknightsParagraphs(text, offsets);
    assert.equal(parts.length, starts.length + 1, id);
    assert.ok(parts.every(part => part.trim()), id);
    assert.equal(parts.join(''), text, id);
  }
  assert.deepEqual(arknightsParagraphs('原文'), ['原文']);
});

test('Terra and Eorzea reading guides still belong to exactly the intended chapters', async () => {
  const { buildArknightsChapters } = await import('../src/js/modules/arknights-chronicle-model.js');
  const ark = worlds[0].branches.find(branch => branch.id === 'mainline');
  assert.deepEqual(ark.chapterGuides, arkChapters);
  const { chapters } = buildArknightsChapters(ark.eras, { chapterGuides: ark.chapterGuides });
  assert.equal(chapters.length, Object.keys(arkChapters).length);
  assert.equal(ffMap.length, Object.keys(ffChapters).length);
  for (const chapter of chapters) {
    const guide = arkChapters[keyFor(chapter.records.map(record => record.id))];
    assert.equal(chapter.title, guide.title);
    assert.equal(chapter.intro, guide.intro);
  }
  for (const chapter of ffMap) {
    const guide = ffChapters[keyFor(chapter.eventIds)];
    assert.equal(chapter.title, guide.title);
    assert.equal(chapter.introduction, guide.intro);
    assert.doesNotMatch(chapter.introduction, /##|\.\.\.|…$/u);
  }
  for (const guides of [arkChapters, ffChapters]) {
    const list = Object.values(guides);
    assert.equal(new Set(list.map(entry => entry.title)).size, list.length);
    assert.equal(new Set(list.map(entry => entry.intro)).size, list.length);
  }
});

test('the Sixth Astral Era follows the dated table without turning durations into years', () => {
  const era = worlds[1].branches.find(branch => branch.id === 'mainline').eras.find(item => item.id === 'sixth-astral-era');
  const order = era.events.map(record => record.id);
  const chapters = ffMap.filter(c => c.eraId === era.id);
  assert.deepEqual(order, chapters.flatMap(c => c.eventIds));
  assert.deepEqual(order.filter(id => !id.startsWith('ff14-year-')), Object.keys(sixth));
  assert.equal(order.length, 174);
  assert.equal(era.events.filter(event => event.dateDisplay.endsWith('前后')).length, 31);
  const repeatedYear = [];
  let previous = 0;
  for (const record of era.events) {
    const match = /^第六星历(元|[1-9]\d+)年(前后)?$/.exec(record.dateDisplay);
    assert.ok(match, record.id);
    const year = match[1] === '元' ? 1 : Number(match[1]);
    assert.ok(year >= previous, record.id);
    if (year === previous) repeatedYear.push(record.id);
    previous = year;
    assert.ok(record.description.trim().length > 4, record.id);
    assert.doesNotMatch(record.description, /(?:将|约|因为?|在了|[，（(])$/u);
    assert.ok(record.sources.some(s => decodeURI(s.url).endsWith('/第六星历年表')), record.id);
  }
  // 1470 and 1500 each have an exact date and an approximate one. The other pairs share a row.
  assert.deepEqual(repeatedYear, ['ff14-074', 'ff14-092', 'ff14-168', 'ff14-year-1500', 'ff14-207']);
  for (const [id, when] of Object.entries({
    '049': '元年', '050': '10年前后', '060': '600年', '061': '605年',
    '073': '817年', '074': '817年', '076': '873年', '091': '940年前后', '092': '940年前后',
    '167': '1470年', '168': '1470年前后', '179': '1500年', '201': '1557年', '205': '1562年',
    '206': '1563年', '207': '1563年', '216': '1572年',
    'year-0432': '432年', 'year-0750': '750年前后', 'year-1000': '1000年前后',
    'year-1289': '1289年', 'year-1500': '1500年前后', 'year-1560': '1560年',
  })) assert.equal(published.get('ff14-' + id).dateDisplay, '第六星历' + when, id);
  assert.match(published.get('ff14-201').readingNote, /芬戴尔村.*1557年.*英文版.*1562年/);
  assert.match(published.get('ff14-076').description, /三年/);
  assert.match(published.get('ff14-092').description, /二十年/);
  assert.match(published.get('ff14-206').description, /六年前/);
  assert.equal(published.get('ff14-205').description.split('\n\n').length, 9);
  assert.equal(chapters[0].versionRange, '第六星历元年～598年');
  assert.equal(chapters.at(-1).versionRange, '第六星历1567年～1572年');
  assert.match(published.get('evt-543').readingDate, /1097 年 2–4 月/);
  assert.match(published.get('evt-549').readingDate, /1097 年 5–6 月/);
});

test('related reading always leads to a distinct, published FFXIV record', () => {
  const destinations = new Set();
  for (const [id, { furtherReading = [] }] of Object.entries(copy)) {
    for (const { eventId, label } of furtherReading) {
      assert.ok(published.has(eventId) && eventId.startsWith('ff14-'), eventId);
      assert.notEqual(id, eventId);
      assert.ok(label.trim().length >= 4);
      assert.ok(!destinations.has(id + '/' + eventId), id);
      destinations.add(id + '/' + eventId);
      assert.ok(published.get(id).furtherReading.some(link => link.eventId === eventId && link.label === label));
    }
  }
  assert.ok(destinations.has('ff14-060/ff14-year-0432'));
  assert.ok(destinations.has('ff14-year-1289/ff14-123'));
});

test('the original title still finds one record under its reading title, including saved links', async () => {
  const { resolveSavedReading } = await import('../src/js/modules/reading-home-model.js');
  const results = buildSearchRecords(worlds, require('../src/_data/arknightsStories.json'));
  const byId = new Map(results.map(result => [result.meta.recordId, result]));
  assert.equal(results.length, byId.size);
  for (const [id, entry] of Object.entries(copy)) {
    const result = byId.get(id);
    const source = original.get(id);
    assert.equal(result.meta.title, entry.readingTitle || source.title, id);
    assert.ok(result.content.includes(source.title), id);
    assert.ok(result.url.endsWith('#' + id));
    assert.equal(result.meta.date, entry.readingDate || source.dateDisplay, id);
  }
  for (const [index, id] of ['evt-001', 'ff14-060', 'wh-111'].entries()) {
    const saved = resolveSavedReading(worlds[index], { positions: [{ eventId: id, contextId: 'mainline' }], bookmarks: [id] });
    assert.equal(saved.positions[0].title, copy[id].readingTitle || original.get(id).title);
    assert.equal(saved.bookmarks[0].href, byId.get(id).url);
    assert.equal(saved.bookmarks[0].date, byId.get(id).meta.date);
  }
});

test('FFXIV reader and search separate repeated wiki menus from the article, preserving credits', async () => {
  const { formatFf14Prose } = await import('../src/js/modules/ff14-prose.js');
  const results = buildSearchRecords([worlds[1]]);
  const menu = /历史史前文明古代世界与史前文明|杂学世界以太学无影灵灾/;
  for (const { content, meta } of results) {
    const record = original.get(meta.recordId);
    const { blocks, notes } = formatFf14Prose(published.get(record.id));
    if (record.id === 'ff14-l-022') {
      assert.doesNotMatch(content, /站方导读|只剩目录/);
      assert.match(content, /第八灵灾/);
      assert.equal(blocks.filter(b => b.type === 'text').length, 3);
      assert.equal(copy[record.id].furtherReading.length, 5);
      for (const ref of copy[record.id].furtherReading) {
        const cited = original.get(ref.eventId);
        assert.match(cited.description, /黑玫瑰/);
        assert.ok(ref.label.includes(cited.title));
      }
    }
    assert.ok(blocks.some(block => block.type === 'text'), record.id);
    assert.doesNotMatch(content, menu, record.id);
    assert.doesNotMatch(content, /(?:^|\n)#{1,6} |消歧义：/u, record.id);
    if (menu.test(record.description)) assert.match(notes.join(''), menu, record.id);
    if (record.description.includes('访谈翻译')) assert.match(content, /访谈翻译/, record.id);
  }
  assert.match(results.find(item => item.meta.recordId === 'ff14-247').content, /Shinwaryu/);
  assert.ok(formatFf14Prose(original.get('ff14-009')).blocks.some(block => block.type === 'heading' && block.text === '社会'));
});

test('a search passage does not combine the clipped original title with the same body', async () => {
  const { recordMatch } = await import('../src/js/modules/archive-search-aliases.js');
  const ff = buildSearchRecords([worlds[1]]).find(row => row.meta.recordId === 'ff14-060');
  const passage = recordMatch(ff.meta.matchFields, '北洋群岛').excerpt;
  assert.equal(passage, original.get('ff14-060').description);
  const example = '前文。'.repeat(100) + '刻俄柏醒来了。' + '后文。'.repeat(100);
  assert.equal(recordMatch(JSON.stringify([['正文', example]]), '小刻').excerpt, '刻俄柏醒来了。');
  assert.equal(recordMatch('not json', '小刻').excerpt, '');
});
