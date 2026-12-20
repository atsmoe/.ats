const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSearchRecords } = require('../scripts/build-search').loadSearchData();
const { inReadingOrder } = require('../src/editorial/ff14-reading.cjs');
const copy = require('../src/_data/readingCopy');
const storySteps = require('../src/_data/arknightsStories.json').flatMap(story => story.steps);
const terra = require('../src/editorial/arknights-titles.json');
const sixth = require('../src/editorial/ff14-titles.json');
const arkChapters = require('../src/editorial/arknights-chapters.json');
const ffChapters = require('../src/editorial/ff14-chapters.json');
const ffMap = require('../src/assets/data/ff14-chapters.json').chapters;
const worlds = ['arknights', 'ff14'].map(id => require('../dist/data/' + id + '.json'));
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

test('split passages stay adjacent, dates remain qualified and archive order is never mutated', () => {
  const era = worlds[1].branches.find(branch => branch.id === 'mainline').eras.find(item => item.id === 'sixth-astral-era');
  const before = era.events.map(record => record.id);
  const order = inReadingOrder(era).map(record => record.id);
  assert.deepEqual(era.events.map(record => record.id), before);
  assert.deepEqual(order, ffMap.filter(c => c.eraId === era.id).flatMap(c => c.eventIds));
  assert.deepEqual(order, Object.keys(sixth));
  for (const [index, id] of order.entries()) {
    const record = published.get(id);
    if (id === 'ff14-049') assert.equal(record.dateDisplay, '第六星历元年');
    else assert.match(record.readingDate, /年份待考/);
    if (['ff14-073', 'ff14-091', 'ff14-206'].includes(id)) {
      assert.ok(record.readingNote);
      assert.match(published.get(order[index + 1]).readingNote, /接上条/);
    }
  }
  assert.match(published.get('evt-543').readingDate, /1097 年 2–4 月/);
  assert.match(published.get('evt-549').readingDate, /1097 年 5–6 月/);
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
  for (const [index, id] of ['evt-001', 'ff14-060'].entries()) {
    const saved = resolveSavedReading(worlds[index], { positions: [{ eventId: id, contextId: 'mainline' }], bookmarks: [id] });
    assert.equal(saved.positions[0].title, copy[id].readingTitle);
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
      assert.match(content, /站方导读/);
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
