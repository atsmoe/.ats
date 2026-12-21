const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const index = require('../src/_data/ff14Index');
const source = require('../src/_data/ff14.json');
const mentions = require('../src/editorial/ff14-mentions.json');
const entries = index.categories.flatMap(category => category.sections.flatMap(group => group.entries));
const html = fs.readFileSync(path.join(__dirname, '../dist/ff14-index.html'), 'utf8');

function records(branch) {
  return [...(branch.eras || []).flatMap(era => era.events), ...(branch.subBranches || []).flatMap(records)];
}
const published = new Map(source.subEntities.flatMap(entity => entity.timeline.branches.flatMap(records)).map(row => [row.id, row]));

test('FFXIV index separates subjects, readings and external references', () => {
  assert.equal(index.categories.length, 5);
  assert.equal(index.categories.reduce((sum, category) => sum + category.count, 0), entries.length);
  assert.equal(new Set(entries.map(row => row.name)).size, index.count);
  assert.ok(index.count >= 1223);
  assert.equal(entries.filter(row => row.recordId).length, index.linked);
  assert.ok(index.linked >= 503);
  assert.equal((html.match(/class="ff-index-read"/g) || []).length, index.linked);
  assert.equal((html.match(/aria-label="在中文维基查看/g) || []).length, index.count);
  for (const entry of entries) {
    assert.equal(new URL(entry.wiki).origin, 'https://ff14.huijiwiki.com');
    assert.equal(decodeURIComponent(new URL(entry.wiki).pathname), '/wiki/' + entry.name);
    assert.equal(Boolean(entry.kind), Boolean(entry.recordId), entry.name);
    if (!entry.recordId) continue;
    const target = published.get(entry.recordId);
    assert.ok(target, entry.name);
    assert.ok(html.includes('ff14-chronicle.html#' + target.id));
    if (entry.kind === '专篇') {
      assert.ok([entry.name, ...entry.aliases.split(' ')].includes(target.title), entry.name);
    }
  }
  assert.equal(entries.find(row => row.name === '瓦兰').recordId, undefined);
  assert.equal(entries.find(row => row.name === '阿莉塞·莱韦耶勒尔').recordId, 'ff14-l-083');
  assert.equal(entries.find(row => row.name === '无名浮岛').recordId, 'ff14-401');
});

test('every editorial mention exists in the visible article, outside archived wiki menus', async () => {
  const { formatFf14Prose } = await import('../src/js/modules/ff14-prose.js');
  const destinations = entries.filter(row => row.kind === '文中提及');
  assert.deepEqual(Object.fromEntries(destinations.map(row => [row.name, row.recordId])), mentions);
  for (const { name, recordId } of destinations) {
    const { blocks } = formatFf14Prose(published.get(recordId));
    assert.ok(blocks.some(block => block.text.includes(name)), name);
  }
});
