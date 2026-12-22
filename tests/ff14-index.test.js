const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const index = require('../src/_data/ff14Index');
const source = require('../dist/data/ff14.json');
const mentions = require('../src/editorial/ff14-mentions.json');
const entries = index.categories.flatMap(category => category.sections.flatMap(group => group.entries));
const html = fs.readFileSync(path.join(__dirname, '../dist/ff14-index.html'), 'utf8');

function records(branch) {
  return [...(branch.eras || []).flatMap(era => era.events), ...(branch.subBranches || []).flatMap(records)];
}
const published = new Map(source.branches.flatMap(records).map(row => [row.id, row]));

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
    assert.equal(decodeURIComponent(new URL(entry.wiki).pathname), '/wiki/' + (entry.brief?.fullName || entry.name));
    assert.equal(Boolean(entry.kind), Boolean(entry.recordId), entry.name);
    if (!entry.recordId) continue;
    const target = published.get(entry.recordId);
    assert.ok(target, entry.name);
    const query = entry.kind === '文中提及' ? '?mention=' + encodeURIComponent(entry.name) : '';
    assert.ok(html.includes('ff14-chronicle.html' + query + '#' + target.id), entry.name);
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

test('each index-only name has its own short account, with quest links separate from articles', () => {
  const briefs = entries.filter(row => !row.recordId);
  assert.equal(briefs.length, index.briefCount);
  assert.equal(index.count, index.linked + index.briefCount);
  assert.equal((html.match(/class="ff-brief"/g) || []).length, briefs.length);
  assert.equal(new Set(briefs.map(row => row.brief?.text)).size, briefs.length);
  for (const { name, brief, questUrl, wiki } of briefs) {
    assert.ok(brief?.text.length >= 20 && brief.text.length < 190, name);
    assert.doesNotMatch(brief.text, /请帮忙|截图|任务列表|上传画廊|\[图片|\[表格|^简介|待补|<.*?>|https?:|^##/u);
    if (brief.ref) {
      assert.ok(brief.ref.label);
      assert.notEqual(decodeURIComponent(brief.ref.url), decodeURIComponent(wiki), name);
      assert.ok(['https://ff14.huijiwiki.com','https://ffxiv.consolegameswiki.com'].includes(new URL(brief.ref.url).origin));
    }
    if (brief.questId) {
      assert.ok(brief.quest && Number.isInteger(brief.questId));
      assert.equal(questUrl, 'https://ff14.huijiwiki.com/wiki/Data:Quest/' + brief.questId + '.json');
    } else if (brief.quest) assert.equal(decodeURIComponent(questUrl), 'https://ff14.huijiwiki.com/wiki/任务:' + brief.quest);
    if (brief.episode) assert.ok(published.has(brief.episode), name);
  }
  assert.match(entries.find(r => r.name === '炼金术士行会').brief.text, /福隆戴尔/);
  assert.match(entries.find(r => r.name === '瓦兰').brief.text, /秦福特/);
  assert.equal(entries.find(r => r.name === '死亡大地终末焦土').brief.episode, 'ff14-339');
});

test('FFXIV topic headings identify the right event, employer or home region', () => {
  const headings = new Map(index.categories[0].sections.flatMap(section =>
    section.entries.map(entry => [entry.name, section.title])));
  for (const [name, heading] of [
    ['皮蒂', '彩蛋狩猎'], ['达米利奥', '星芒节'], ['杰西', '加隆德炼铁厂'],
    ['沃卢斯', '加雷马'], ['拉札罕星战士团', '萨维奈岛'], ['格洛部', '太阳神草原'],
    ['娜娜莫', '乌尔达哈王室'], ['劳伦修斯', '水晶义勇队第三分队'],
  ]) assert.equal(headings.get(name), heading, name);
});

test('the search shortcuts cover each brief, including the attested longer names', () => {
  const { briefs } = JSON.parse(fs.readFileSync(path.join(__dirname, '../dist/pagefind/direct.json'), 'utf8'));
  const names = new Set(briefs);
  for (const { name, brief, aliases } of entries.filter(r => r.brief)) {
    assert.ok(names.has(name), name);
    if (brief.fullName) {
      assert.ok(brief.fullName.includes(name) && aliases.includes(brief.fullName), name);
      assert.ok(names.has(brief.fullName), name);
    }
  }
  assert.ok(names.has('剑乙矢') && names.has('杰西·杰伊'));
  assert.equal(index.briefCount, Object.keys(require('../src/editorial/ff14-briefs.json')).length);
});
