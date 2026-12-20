const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const site = require('../src/_data/site.js')();
const highlights = require('../src/_data/highlights.js');
const dist = path.resolve(__dirname, '../dist');
const page = file => fs.readFileSync(path.join(dist, file), 'utf8');

test('the directory, details and personal reading shelves follow the actual search index', () => {
  const manifest = JSON.parse(page('pagefind/archive.json'));
  const home = page('index.html');
  assert.match(home, /<meta property="og:image" content="[^"]+\/nebula\.webp"/);
  assert.doesNotMatch(home, /observatory\/orbit(-\d+)?\.webp/);
  const library = page('library.html');
  assert.deepEqual(Object.fromEntries(site.worldList.map(world => [world.id, world.count])), manifest.worlds);
  assert.equal(site.total, manifest.total.toLocaleString('zh-CN'));
  assert.ok(home.includes('<b>' + site.total + '</b>'));
  for (const world of site.worldList) {
    assert.ok(home.includes('data-sub="' + world.title + ' · ' + world.count + ' 条记录"'), world.id);
    assert.ok(home.includes('data-cover="' + world.preview + '"'));
    assert.notEqual(world.preview, world.art, 'the world preview has a separate scene');
    assert.ok(fs.existsSync(path.join(dist, 'assets/images/observatory', world.preview + '-1080.webp')));
    assert.ok(library.includes('data-reading-home="' + world.id + '"'), world.id);
    assert.ok(library.includes('href="./' + world.chroniclePage + '" data-reading-start'), world.id);
    const portal = page(world.page);
    for (const item of [...world.features, world.spotlight]) {
      assert.ok(portal.includes('href="./' + item.href + '"'), world.id + ' ' + item.href);
    }
    assert.ok(highlights[world.id].length > 1);
    for (const item of highlights[world.id]) {
      assert.ok(item.summary && item.title && item.href && item.context, world.id);
      assert.ok(home.includes(item.context) && !item.context.includes('undefined'), item.title);
      assert.ok(home.includes('href="./' + item.href + '"'), item.href);
    }
  }
});

test('all responsive artwork resolves locally with the declared width descriptors', async () => {
  const files = new Map();
  const catalogs = ['wh40k-factions', 'wh40k-war-zones', 'ff14-journeys', 'ff14-reflections', 'arknights-stories'];
  for (const file of ['index.html', 'about.html', ...site.worldList.map(world => world.page), ...catalogs.map(name => name + '.html')]) {
    const sets = [...page(file).matchAll(/<img class="landscape"[^>]*srcset="([^"]+)"/g)];
    assert.ok(sets.length, file);
    for (const [, candidates] of sets) {
      assert.equal(candidates.split(',').length, 3);
      for (const item of candidates.split(',')) {
        const [src, width] = item.trim().split(' ');
        assert.match(src, /^\.\/assets\/images\/observatory\/[a-z0-9-]+\.webp$/);
        files.set(src, parseInt(width, 10));
      }
    }
  }
  const topics = require('../src/_data/arknightsTopics.js')();
  assert.equal(files.size, 3 * (site.worldList.length + 2 + topics.length + catalogs.length));
  for (const [file, width] of files) {
    const image = await sharp(path.join(dist, file)).metadata();
    assert.equal(image.width, width, file);
    assert.equal(image.format, 'webp');
  }
});

test('pages load local styles using their own build revision and no external font dependency', () => {
  for (const file of fs.readdirSync(dist).filter(name => name.endsWith('.html'))) {
    const html = page(file);
    assert.doesNotMatch(html, /<link\b[^>]*href="https?:\/\/[^"]*(?:fonts\.|\.css)/);
    const revision = html.match(/data-version="([^"]+)"/)?.[1];
    const styles = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)];
    if (file === 'star-map-b4-prototype.html') {
      // The preserved standalone prototype embeds its own CSS.
      assert.match(html, /<style>[\s\S]+<\/style>/);
    } else assert.ok(styles.length, file);
    for (const [, href] of styles) {
      const url = new URL(href, 'https://archive.test/.ats/');
      assert.equal(url.origin, 'https://archive.test', file);
      assert.equal(url.searchParams.get('v'), revision, file);
      assert.ok(page(url.pathname.slice('/.ats/'.length)).trim(), href);
    }
  }
});

test('archive chunks are addressable, content-versioned and within the original total budget', () => {
  const visited = new Set();
  function weight(name) {
    if (visited.has(name)) return 0;
    visited.add(name);
    const script = page(name);
    let bytes = Buffer.byteLength(script);
    for (const [, reference] of script.matchAll(/(?:import\(|from\s*|import\s*)["'](\.\/[^"']+\.js)["']/g)) {
      const target = path.posix.join(path.posix.dirname(name), reference);
      assert.match(target, /^js\/chunks\/[\w-]+-[A-Z0-9]{8}\.js$/);
      bytes += weight(target);
    }
    return bytes;
  }
  const total = weight('js/bundle.js');
  assert.ok(total <= 180 * 1024, 'total archive scripts ' + total);
  assert.ok(Buffer.byteLength(page('js/bundle.js')) < 32 * 1024);
  for (const chunk of fs.readdirSync(path.join(dist, 'js/chunks'))) {
    assert.ok(visited.has('js/chunks/' + chunk), 'unused chunk ' + chunk);
  }
});
