const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const DATA_PATH = path.join(__dirname, '..', 'src', '_data', 'ff14.json');
const CATALOG_PATH = path.join(__dirname, '..', 'src', '_data', 'ff14Catalog.js');

function loadData() {
  delete require.cache[require.resolve(DATA_PATH)];
  return require(DATA_PATH);
}

function collectRecords(branch, records = []) {
  for (const era of branch.eras || []) records.push(...(era.events || []));
  records.push(...(branch.endings || []));
  for (const child of branch.subBranches || []) collectRecords(child, records);
  return records;
}

test('FFXIV archive declares an exact current coverage boundary', () => {
  const { archive } = loadData();

  assert.equal(archive.coverage.asOf, '2026-12-22');
  assert.equal(archive.coverage.currentPatch, '7.58');
  assert.equal(archive.coverage.storyThrough, '7.56 Part 2');
  assert.ok(archive.coverage.sources.some(source => source.title === 'Patch 7.57 Notes'));
  assert.match(archive.coverage.notice, /7\.56.*天际的行路.*第二部.*7\.58/);
  assert.ok(
    archive.coverage.sources.some(source => /Patch 7\.58 Notes/.test(source.title)),
    'the current patch boundary needs an official release source',
  );
  assert.ok(archive.coverage.sources.some(source => /^https:\/\//.test(source.url)));
});

test('FFXIV current chronicle separates the old-star finale from the new adventure', () => {
  const data = loadData();
  const mainline = data.subEntities[0].timeline.branches.find(branch => branch.id === 'mainline');
  const latestEra = mainline.eras.at(-1);
  const latestIds = latestEra.events.map(record => record.id);

  assert.equal(latestEra.id, 'newfound-adventure');
  assert.deepEqual(latestIds.map(id => id.slice(5)), [
    '332', '381', '382', '383', '384', '385', '386', '387', '388', '389', '390', '391',
    '333', '334', '392', '393', '394', '395', '335', '396', '397', '398',
    'patch-071', 'patch-072', '336', 'patch-074', '337', '399', '400', '401', '338',
  ]);
  assert.match(latestEra.events[0].title, /崭新的冒险/);
  const versions = mainline.eras.slice(-5).flatMap(era => era.events)
    .flatMap(entry => entry.tags.filter(tag => /^\d+\.\d+$/.test(tag)));
  assert.deepEqual([...new Set(versions.filter(v => Number(v) >= 4.4))], [
    '4.4', '4.5', '4.56', '5.0', '5.1', '5.2', '5.3', '5.4', '5.5', '5.55', '6.0',
    '6.1', '6.2', '6.3', '6.4', '6.5', '6.55', '7.0', '7.1', '7.2', '7.3', '7.4', '7.5', '7.56',
  ]);
  assert.deepEqual(latestEra.events.slice(-9).map(entry => entry.title), [
    '与未知邂逅', '永久探求者', '明日的路标', '雾中奇境', '天际的行路·第一部', '凌冬会的主张',
    '曾经的雪景与突如其来的寒风', '冻结的世界', '天际的行路·第二部',
  ]);
  const latest = latestEra.events.at(-1);
  assert.match(latest.description, /大至日/);
  assert.ok(latest.sources.some(source => source.title === 'Patch 7.56 Notes'));
  const stops = data.archive.journeys.at(-1).recordIds;
  assert.equal(stops[0], 'ff14-333');
  assert.equal(stops.at(-1), latest.id);
  assert.deepEqual(stops, latestIds.filter(id => stops.includes(id)));
  assert.ok(stops.includes('ff14-401'));
});

test('FFXIV 6.0 era contains Endwalker events rather than reclassified earlier dialogue', () => {
  const data = loadData();
  const mainline = data.subEntities[0].timeline.branches.find(branch => branch.id === 'mainline');
  const endwalker = mainline.eras.find(era => era.id === 'endwalker');

  assert.deepEqual(endwalker.events.map(record => Number(record.id.slice(5))), [
    371, 372, 373, 374, 375, 328, 327, 376, 377, 329, 378, 330, 379, 380, 331,
  ]);
  const report = mainline.eras.find(era => era.id === 'endwalker-history');
  assert.equal(report.events.length, 14);
  assert.match(report.events.find(r => r.id === 'ff14-022').dateDisplay, /第六星历 1311 年/);
  assert.ok(report.events.every(r => r.sources.some(s => s.title.includes('末日的真相'))));
  for (const record of endwalker.events) {
    assert.match(record.dateDisplay, /6\.0/);
    assert.ok(record.tags.includes('6.0'));
    assert.doesNotMatch(record.description, /那布里亚勒斯|暗之战士我想你们应该听说过|## 虚无界之门/);
  }
});

test('FFXIV reflection histories are canonical records, not mislabeled endings', () => {
  const data = loadData();
  const reflections = data.subEntities[0].timeline.branches.find(branch => branch.id === 'shards');

  for (const reflection of reflections.subBranches) {
    assert.equal(reflection.endings, undefined, `${reflection.id} must not model history as endings`);
    assert.ok(reflection.eras?.[0]?.events.length > 0, `${reflection.id} needs a history era`);
    for (const record of reflection.eras[0].events) {
      assert.ok(record.id);
      assert.ok(record.dateDisplay);
    }
  }

  assert.equal(reflections.name, '镜像世界');
  assert.doesNotMatch(JSON.stringify(reflections), /第一碎片|第十三碎片/);
  const thirteenth = reflections.subBranches.find(branch => branch.id === 'shard-13');
  const record = thirteenth.eras[0].events.find(item => item.id === 'ff14-s13-001');
  assert.doesNotMatch(record.description, /唯一保留了自我/);
  assert.deepEqual(record.characters, ['零']);
});

test('every published FFXIV record has a traceable source', () => {
  const data = loadData();
  const records = data.subEntities[0].timeline.branches.flatMap(branch => collectRecords(branch));

  assert.ok(records.length >= 588);
  for (const record of records) {
    assert.ok(
      record.sources?.some(source => /^https:\/\//.test(source.url)),
      `${record.id} needs a traceable source`,
    );
  }
});

test('FFXIV catalog exposes only admitted clear media alongside fourteen reflections and eight journey constellations', async () => {
  delete require.cache[require.resolve(CATALOG_PATH)];
  const catalog = await require(CATALOG_PATH)();
  const recordIds = new Set(
    loadData().subEntities[0].timeline.branches.flatMap(branch => (
      collectRecords(branch).map(record => record.id)
    )),
  );

  assert.equal(catalog.reflections.length, 14);
  assert.deepEqual(
    catalog.reflections.filter(reflection => reflection.recordIds.length > 0).map(item => item.id),
    ['source', ...[1, 2, 3, 4, 5, 6, 7, 9, 10, 12, 13].map(n => 'reflection-' + n)],
  );
  const inferred = catalog.reflections.filter(world => world.tone === 'rejoined');
  assert.deepEqual(inferred.map(r => r.recordIds[0]), [
    'ff14-033', 'ff14-042', 'ff14-029', 'ff14-046', 'ff14-217', 'ff14-048', 'ff14-031',
  ]);
  assert.ok(inferred.every(r => r.status.includes('推定') && r.sources.some(s => s.url.endsWith('/The_Reflections'))));
  assert.deepEqual(catalog.reflections[4].recordIds, ['ff14-400', 'ff14-401', 'ff14-338']);
  assert.deepEqual(catalog.reflections.filter(r => r.tone === 'quiet').map(r => r.id), ['reflection-8', 'reflection-11']);
  assert.equal(catalog.journeys.length, 8);
  assert.deepEqual(
    catalog.journeys.map(journey => journey.id),
    ['legacy', 'reborn', 'heavensward', 'stormblood', 'shadowbringers', 'endwalker', 'newfound', 'dawntrail'],
  );

  for (const entry of [
    ...catalog.reflections.filter(reflection => reflection.recordIds.length > 0),
    ...catalog.journeys,
  ]) {
    assert.ok(entry.sources?.some(source => /^https:\/\//.test(source.url)), `${entry.id} needs a source`);
    assert.ok(entry.recordIds.every(recordId => recordIds.has(recordId)), `${entry.id} has a dangling record`);
  }

  for (const reflection of catalog.reflections.filter(item => item.recordIds.length === 0)) {
    assert.deepEqual(reflection.sources, [], `${reflection.id} must not imply per-node evidence`);
  }

  const rawEntries = [
    ...loadData().archive.reflections,
    ...loadData().archive.journeys,
  ];
  for (const entry of rawEntries) {
    assert.equal(entry.records, undefined, `${entry.id} must not embed record copies`);
    assert.equal(entry.events, undefined, `${entry.id} must not embed event copies`);
  }

  const visibleImages = catalog.chronicleSections
    .flatMap(section => section.events)
    .flatMap(record => record.images || []);
  assert.ok(visibleImages.length > 0, 'the catalog should expose admitted local originals');
  for (const image of visibleImages) {
    assert.match(image.src, /^\.\/assets\/images\/ff14\//);
    assert.ok(image.displayWidth * 1.5 <= image.width);
    assert.ok(image.displayHeight * 1.5 <= image.height);
  }
});
