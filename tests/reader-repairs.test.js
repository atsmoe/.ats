const test = require('node:test');
const assert = require('node:assert/strict');
const worlds = Object.fromEntries(['arknights','ff14','wh40k'].map(id => [id, require('../dist/data/' + id + '.json')]));

function records(id) {
  return worlds[id].branches.flatMap(function visit(branch) {
    return [...(branch.eras || []).flatMap(era => era.events), ...(branch.subBranches || []).flatMap(visit)];
  });
}

const ff = new Map(records('ff14').map(r => [r.id, r]));
test('an entry adds information beyond the heading, ignoring spaces, punctuation and quotation marks', async () => {
  const { formatFf14Prose } = await import('../src/js/modules/ff14-prose.js');
  const { terraParagraphs } = require('../src/js/modules/terra-prose.cjs');
  const normalized = t => t.normalize('NFKC').replace(/[\p{P}\s]/gu, '').toLowerCase();
  const repeated = [];
  for (const world of Object.keys(worlds)) {
    const endings = world === 'arknights' ? worlds.arknights.branches
      .find(branch => branch.id === 'if-integrated').subBranches.flatMap(branch => branch.endings) : [];
    for (const record of [...records(world), ...endings]) {
      const words = world === 'arknights' ? terraParagraphs(record).join('')
        : world === 'ff14' ? formatFf14Prose(record).blocks.map(block => block.text).join('')
          : record.readingText || record.description;
      const text = normalized(words);
      if (!text || text === normalized(record.readingTitle || record.title)) repeated.push(record.id);
    }
  }
  assert.deepEqual(repeated, []);
});

test('every heading in the published FFXIV reader has prose and each endnote has a destination', async () => {
  const { formatFf14Prose } = await import('../src/js/modules/ff14-prose.js');
  const failures = [];
  const seen = new Set();
  for (const r of ff.values()) {
    const { blocks } = formatFf14Prose(r);
    for (const [i, block] of blocks.entries()) {
      const next = blocks[i + 1];
      if (block.type === 'heading' && (!next || (next.type === 'heading' && next.depth <= block.depth))) {
        failures.push([r.id, block.text]);
      }
      if (/https?:|请帮忙上传|上传画廊|未知物品|^(?:→图的注释|↑)|\[\d+\]/u.test(block.text)) failures.push([r.id, 'unclean text']);
      for (const [, n] of block.text.matchAll(/〔注(\d+)〕/g)) {
        const ref = r.readingNotes?.[n];
        if (!ref?.title || !(ref.url || ref.text)) failures.push([r.id, n]);
        seen.add(r.id + '/' + n);
      }
    }
    for (const [n, ref] of Object.entries(r.readingNotes || {})) {
      assert.ok(seen.has(r.id + '/' + n), r.id);
      if (ref.url) assert.equal(new URL(ref.url).protocol, 'https:');
    }
  }
  assert.deepEqual(failures, []);
  assert.ok(seen.size >= 13);
  for (const [id, words] of [
    ['ff14-l-007', ['度玛','拉巴纳斯塔','黎铎拉纳','瓯博讷','女王古殿','扎杜诺尔']],
    ['ff14-l-017', ['忆晶师','暗之泛滥','蛇心','高贝扎','虚无界之门']],
    ['ff14-l-021', ['回路','调魂器','记忆']],
  ]) {
    const article = formatFf14Prose(ff.get(id)).blocks.map(b => b.text).join(' ');
    for (const word of words) assert.ok(article.includes(word), word);
  }
  const dynamis = ff.get('ff14-l-013');
  assert.match(dynamis.readingText, /质量和能量.*68\.3%/u);
  assert.match(dynamis.readingNotes[1].url, /VoiceMan_06004\.csv.*#L438-L440$/u);
  assert.notDeepEqual(formatFf14Prose(ff.get('ff14-014')).blocks, formatFf14Prose(ff.get('ff14-l-008')).blocks);
  for (const [name, id] of Object.entries(require('../src/editorial/ff14-mentions.json'))) {
    assert.ok(formatFf14Prose(ff.get(id)).blocks.some(b => b.text.includes(name)), name + ' / ' + id);
  }
});

test('every Terra entry has a readable body, verified routes and unchanged source text', () => {
  const { terraParagraphs } = require('../src/js/modules/terra-prose.cjs');
  const rows = records('arknights').filter(r => r.id.startsWith('evt-'));
  const byId = new Map(rows.map(r => [r.id, r]));
  const source = require('../src/_data/arknights.json').subEntities.flatMap(entity =>
    (entity.timeline?.branches || []).filter(b => b.id === 'mainline').flatMap(b => b.eras.flatMap(era => era.events)));
  assert.equal(rows.length, 922);
  for (const raw of source) {
    const r = byId.get(raw.id);
    const body = terraParagraphs(r).join('');
    assert.ok(body.length && body.replace(/[。，,.]/g, '') !== (r.readingTitle || r.title).replace(/[。，,.]/g, ''), raw.id);
    assert.doesNotMatch(body, /[\p{Script=Han}],[\p{Script=Han}]|[。！？]。|[，,]。/u, raw.id);
    assert.equal(r.description, raw.description, raw.id);
    if (raw.description === raw.title && !r.readingTitle) assert.ok(r.readingText, raw.id);
    for (const route of r.relatedEvents || []) {
      assert.ok(byId.has(route.eventId) && route.eventId !== raw.id && route.label.length > 3, raw.id);
    }
  }
  assert.match(terraParagraphs(byId.get('evt-136')).join(''), /税务特使.*受审.*1019.*大选/);
  assert.match(terraParagraphs(byId.get('evt-137')).join(''), /殴打。尽管/);
  assert.match(terraParagraphs(byId.get('evt-507')).join(''), /6:03，14 号设施/);
  assert.match(terraParagraphs(byId.get('evt-259')).join(''), /6152\.31/);
  assert.match(terraParagraphs(byId.get('evt-088')).join(''), /《两国令》。东国/);
  for (const n of [136, 316, 402, 425]) assert.ok(byId.get('evt-' + n).relatedEvents.length >= 2);
});

test('every War in Heaven page links a section and every disputed record explains the disputed wording', () => {
  const events = records('wh40k');
  const war = events.filter(r => +r.id.slice(3) >= 17 && +r.id.slice(3) <= 90);
  assert.equal(war.length, 74);
  for (const record of war) {
    assert.ok(record.readingText?.length > 28, record.id);
    assert.ok(record.readingSources.some(s => s.url.includes('War_in_Heaven') && new URL(s.url).hash), record.id);
    for (const ref of record.readingSources) {
      assert.ok(ref.title && new URL(ref.url).protocol === 'https:', record.id);
    }
  }
  const get = id => events.find(r => r.id === id);
  const disputed = worlds.wh40k.archive.coverage.excludedRecordIds.map(get);
  assert.equal(disputed.length, 7);
  assert.equal(new Set(disputed.map(r => r.readingNote)).size, 7);
  for (const record of disputed) {
    assert.ok(record.readingNote.length > 25, record.id);
    assert.ok(record.readingSources.some(s => s.url !== record.sources[0].url), record.id);
  }
  assert.ok(get('wh-075').readingSources.some(s => s.url.endsWith('#Enslaver_Plague') && s.title.includes('24–26')));
  assert.match(get('wh-009').readingNote, /星际战士/);
  assert.match(get('wh-005').readingNote, /硅基/);
  assert.doesNotMatch(worlds.wh40k.archive.coverage.notice, /VERIFIED/);
  assert.match(get('wh-107').readingTitle, /铁人/);
});
