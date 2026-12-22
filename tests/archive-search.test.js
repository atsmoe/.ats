const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSearchData } = require('../scripts/build-search');

const ROOT = path.resolve(__dirname, '..');
const { buildSearchRecords, SEARCH_WORLD_IDS, segmentSearchText, searchTerms, compactSearchExcerpt } = loadSearchData();
const read = relative => JSON.parse(fs.readFileSync(path.join(ROOT, relative), 'utf8'));
const worlds = SEARCH_WORLD_IDS.map(id => read(`dist/data/${id}.json`));
const records = buildSearchRecords(worlds);
const stories = require('../src/_data/arknightsStories.json');
const previous = require('../src/editorial/previous-titles.json');

test('story text enriches its original search records without duplicate results or archive edits', () => {
  const before = JSON.stringify([worlds, stories]);
  const enriched = buildSearchRecords(worlds, stories);
  assert.equal(JSON.stringify([worlds, stories]), before);
  assert.equal(enriched.length, records.length);
  assert.deepEqual(enriched.map(record => record.url), records.map(record => record.url));
  assert.equal(enriched.filter(record => record.meta.storyId).length, 32);
  for (const story of stories) {
    for (const [index, step] of story.steps.entries()) {
      const result = enriched.find(record => record.meta.recordId === step.eventId);
      const original = records.find(record => record.meta.recordId === step.eventId);
      assert.equal(result.meta.title, step.title);
      assert.equal(result.meta.storyId, story.id);
      assert.equal(result.meta.storyTitle, story.title);
      assert.equal(result.meta.storyPosition, `${index + 1} / ${story.steps.length}`);
      assert.equal(result.meta.storySummary, step.summary);
      assert.equal(result.meta.dateNote, step.dateNote || '');
      assert.ok(result.content.includes(step.summary));
      assert.ok(result.content.includes(original.content));
      assert.ok(result.content.includes(original.meta.title));
      assert.equal(JSON.parse(result.meta.matchFields).find(([label]) => label === '故事导读')[1], [story.title, step.label, step.summary].join('\n'));
    }
  }
  const enrichedOtherWorlds = enriched.filter(record => record.meta.worldId !== 'arknights');
  assert.deepEqual(enrichedOtherWorlds, records.filter(record => record.meta.worldId !== 'arknights'));
});

test('a copied earlier heading finds the same record and the current title', () => {
  const { terms } = require('../src/js/modules/terra-search.cjs');
  for (const [id, title] of Object.entries(previous)) {
    // Terms such as 大远征 and 其他 can also appear in unrelated articles.
    const matches = records.filter(row => row.content.includes(title) &&
      JSON.parse(row.meta.matchFields).some(([key, value]) => key === '旧标题' && value === title));
    assert.deepEqual(matches.map(row => row.meta.recordId), [id], title);
    const { meta } = matches[0];
    assert.notEqual(meta.title, title);
    assert.deepEqual(JSON.parse(meta.matchFields).find(([key]) => key === '旧标题'), ['旧标题', title]);
    if (meta.worldId === 'arknights') {
      const entry = worlds[0].branches[0].eras.flatMap(era => era.events).find(row => row.id === id);
      assert.ok(terms(entry).includes(title.normalize('NFKC')), id);
    }
  }
  const ending = records.filter(row => row.content.includes('终途的终点'));
  assert.deepEqual(ending.map(row => row.meta.recordId).sort(), ['ff14-028', 'ff14-331']);
});

test('story search rejects ambiguous, unsafe and non-Arknights references', () => {
  const story = { ...stories[0], steps: [stories[0].steps[0]] };
  assert.throws(() => buildSearchRecords(worlds, [story, story]), /Duplicate search story/);
  assert.throws(() => buildSearchRecords(worlds, [story, { ...story, id: 'second' }]), /Duplicate story search reference/);
  assert.throws(() => buildSearchRecords(worlds, [{ ...story, id: '../outside' }]), /Invalid search story/);
  assert.throws(() => buildSearchRecords(worlds, [{ ...story, id: undefined }]), /Invalid search story/);
  assert.throws(() => buildSearchRecords(worlds, [{ ...story, steps: [] }]), /Invalid search story/);
  for (const eventId of ['evt-missing', 'wh-017', 'ff14-001']) {
    assert.throws(() => buildSearchRecords(worlds, [{ ...story, steps: [{ ...story.steps[0], eventId }] }]), /Unresolved Arknights story search reference/);
  }
});

test('search covers every canonical record exactly once without mutating archives', () => {
  const before = JSON.stringify(worlds);
  const projected = buildSearchRecords(worlds);
  assert.equal(JSON.stringify(worlds), before);
  assert.deepEqual(projected.map(record => record.meta.recordId).sort(), Object.keys(read('dist/data/event-index.json')).sort());
  assert.equal(new Set(projected.map(record => record.url)).size, projected.length);
  const mainline = new Map(worlds[0].branches[0].eras.flatMap(era => era.events).map(r => [r.id, r]));
  for (const record of projected) {
    const old = previous[record.meta.recordId];
    const raw = mainline.get(record.meta.recordId);
    const codes = [...new Set((raw?.prtsSources || []).map(x => x.text.trim().normalize('NFKC').toUpperCase().split(/\s+/)[0])
      .filter(x => /^[A-Z0-9]+(?:-[A-Z0-9]+)*-\d+$/.test(x)).map(x => x.toLowerCase()))];
    assert.deepEqual(record.filters, {
      ...(codes.length ? { stage: codes } : {}),
      world: [record.meta.worldId],
      heading: old ? [record.meta.title, old] : [record.meta.title],
    });
    assert.equal(record.language, 'zh');
    assert.ok(record.content.includes(record.meta.title));
    assert.ok(record.meta.context);
  }
});

test('search includes ending conditions and routes and preserves canonical deep links', () => {
  const ending = records.find(record => record.meta.recordId === 'if-ceobe-ending-1');
  assert.equal(ending.url, './arknights-is-ceobe.html?record=if-ceobe-ending-1#if-ceobe-ending-1');
  assert.match(ending.content, /迷尘幻梦/);
  assert.match(ending.content, /未持有「手铳」/);
  assert.match(ending.content, /真菌神殿/);
  assert.doesNotMatch(ending.content, /https?:\/\/|prtsSources|lastReviewedAt/);
  assert.equal(records.find(record => record.meta.recordId === 'ff14-s1-001').url, './ff14-chronicle.html#ff14-s1-001');
  assert.equal(records.find(record => record.meta.recordId === 'wh-013').url, './wh40k-chronicle.html#wh-013');
});

test('search preserves the same disputed-source labels as the WH40K reader', () => {
  const excluded = worlds.find(world => world.world.id === 'wh40k').archive.coverage.excludedRecordIds;
  assert.ok(excluded.length > 0);
  const warnings = records.filter(record => record.meta.warning);
  assert.deepEqual(warnings.map(record => record.meta.recordId).sort(), [...excluded].sort());
  assert.ok(warnings.every(record => record.meta.warning === '来源争议 / 复核中'));
});

test('search rejects unknown worlds and duplicate IDs instead of publishing ambiguous links', () => {
  assert.throws(() => buildSearchRecords([{ world: { id: 'unknown' }, branches: [] }]), /Unknown search world/);
  assert.throws(() => buildSearchRecords([worlds[0], worlds[0]]), /Duplicate search record/);
});

test('proper names use consistent phrase boundaries and excerpts keep readable Chinese', () => {
  assert.equal(segmentSearchText('水月与深蓝之树'), '水 月 与 深 蓝 之 树');
  assert.deepEqual(searchTerms('水月 伊莎玛拉'), ['"水 月"', '"伊 莎 玛 拉"']);
  assert.deepEqual(searchTerms('亚马乌罗提'), ['"亚 马 乌 罗 提"']);
  assert.deepEqual(searchTerms('""'), []);
  assert.deepEqual(searchTerms('， · ：'), []);
  assert.deepEqual(searchTerms('7.3：明日的约定'), ['"7 点 3 明 日 的 约 定"']);
  assert.deepEqual(searchTerms('6152.31米'), ['"6152 点 31 米"']);
  assert.equal(segmentSearchText('向天之路·第一部'), '向 天 之 路 第 一 部');
  assert.equal(segmentSearchText('数小时后，获救'), '数 小 时 后 获 救');
  assert.equal(compactSearchExcerpt('<mark>水</mark> <mark>月</mark> 与 深 蓝 之 树'), '<mark>水</mark><mark>月</mark>与深蓝之树');
  assert.equal(compactSearchExcerpt('<mark>水 </mark><mark>月 </mark>， 此 后'), '<mark>水</mark><mark>月</mark>，此后');
  assert.equal(compactSearchExcerpt('War in Heaven'), 'War in Heaven');
});

test('search layout references only defined local spacing and color tokens', () => {
  const css = fs.readFileSync(path.join(ROOT, 'src/css/archive-search.css'), 'utf8');
  const defined = new Set([...css.matchAll(/(--search-[\w.-]+)\s*:/g)].map(match => match[1]));
  for (const match of css.matchAll(/var\((--search-[\w.-]+)/g)) {
    assert.ok(defined.has(match[1]), `Undefined CSS token: ${match[1]}`);
  }
});

test('production search index agrees with the archive and has real local destinations', () => {
  const manifest = read('dist/pagefind/archive.json');
  assert.equal(manifest.version, read('package.json').version);
  assert.equal(manifest.total, records.length);
  for (const id of SEARCH_WORLD_IDS) {
    assert.equal(manifest.worlds[id], records.filter(record => record.meta.worldId === id).length);
  }
  for (const record of records) {
    const url = new URL(record.url, 'https://archive.invalid/');
    assert.ok(fs.existsSync(path.join(ROOT, 'dist', url.pathname)), record.url);
    assert.equal(decodeURIComponent(url.hash.slice(1)), record.meta.recordId);
  }
  const storyPage = fs.readFileSync(path.join(ROOT, 'dist/arknights-stories.html'), 'utf8');
  for (const record of buildSearchRecords(worlds, stories).filter(record => record.meta.storyId)) {
    assert.ok(storyPage.includes(`id="${record.meta.storyId}"`));
  }
  assert.ok(fs.statSync(path.join(ROOT, 'dist/pagefind/pagefind.js')).size > 0);
  assert.ok(!fs.existsSync(path.join(ROOT, 'dist/.pagefind-build')));
});

test('search stays in a small separate bundle with desktop and mobile navigation entries', () => {
  const html = fs.readFileSync(path.join(ROOT, 'dist/search.html'), 'utf8');
  assert.match(html, /\.\/js\/archive-search\.js/);
  assert.doesNotMatch(html, /src="\.\/js\/(?:bundle|star-map-3d)\.js(?:\?[^"\s]*)?"/);
  assert.match(html, /<noscript>[\s\S]*启用 JavaScript/);
  assert.ok(fs.statSync(path.join(ROOT, 'dist/js/archive-search.js')).size < 18000);
  for (const page of ['index', 'arknights', 'wh40k', 'ff14', 'about']) {
    const output = fs.readFileSync(path.join(ROOT, `dist/${page}.html`), 'utf8');
    assert.equal((output.match(/href="\.\/search\.html"/g) || []).length, 2, page);
    assert.doesNotMatch(output, /src="[^\"]*(?:pagefind|archive-search)/);
  }
});
