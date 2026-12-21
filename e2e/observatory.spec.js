const { test, expect } = require('@playwright/test');

const worlds = ['arknights', 'wh40k', 'ff14'];
const routes = ['evt-375', 'wh-017', 'ff14-001'];

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('the home search shortcut, GET form and result restore a real archive record', async ({ page }) => {
  await page.goto('/.ats/');
  await page.keyboard.press('/');
  const query = page.locator('#map-query');
  await expect(query).toBeFocused();
  await query.fill('古代人与古代社会');
  await query.press('Enter');
  await expect(page.locator('#archive-query')).toHaveValue('古代人与古代社会');
  const first = page.locator('.search-result-link[href$="#ff14-001"]');
  await first.click();
  await expect(page).toHaveURL(/\/\.ats\/ff14-chronicle\.html#ff14-001/);
  await expect(page.locator('#ff14-001')).toBeFocused();
});

test('the star chart preserves a keyboard route back from a dialog and full view', async ({ page }) => {
  await page.goto('/.ats/');
  const expand = page.locator('#map-expand');
  const marker = page.locator('#marker-arknights');
  await expect(expand).toBeVisible();
  const start = await marker.boundingBox();
  await expand.press('Enter');
  await expect(expand).toHaveAttribute('aria-pressed', 'true');
  const expanded = await marker.boundingBox();
  expect(Math.abs(expanded.x - start.x)).toBeGreaterThan(page.viewportSize().width * .15);
  await marker.press('Space');
  await expect(page.locator('#detail-close')).toBeFocused();
  await expect(page.locator('[data-world-detail="arknights"] a')).toHaveCount(4);
  await page.keyboard.press('Escape');
  await expect(marker).toBeFocused();
  await expect(expand).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(expand).toBeFocused();
  await expect(expand).toHaveAttribute('aria-pressed', 'false');
  expect((await marker.boundingBox()).x).toBeCloseTo(start.x, 0);
});

test('a queued close event cannot undo the next chart action', async ({ page }) => {
  await page.goto('/.ats/');
  const expand = page.locator('#map-expand');
  const marker = page.locator('#marker-arknights');
  const dialog = page.locator('#galaxy-detail');

  // Force the narrow interval between native focus restoration and the
  // queued close event without relying on scheduling or arbitrary sleeps.
  for (const next of ['collapse', 'reopen']) {
    await expand.press('Enter');
    await marker.press('Space');
    await expect(page.locator('#detail-close')).toBeFocused();
    await dialog.evaluate((node, action) => new Promise(resolve => {
      node.addEventListener('close', () => resolve(), { once: true });
      node.close();
      document.getElementById(action === 'collapse' ? 'map-expand' : 'marker-ff14').click();
    }), next);

    if (next === 'collapse') {
      await expect(expand).toHaveAttribute('aria-pressed', 'false');
      await expect(expand).toBeFocused();
    } else {
      await expect(dialog).toHaveAttribute('open', '');
      await expect(dialog).toHaveAttribute('aria-hidden', 'false');
      await expect(dialog).not.toHaveAttribute('inert');
      await expect(page.locator('#detail-close')).toBeFocused();
      await expect(page.locator('#detail-enter-btn')).toHaveAttribute('href', /ff14\.html$/);
    }
  }
});

test('rotation and zoom keep the world labels on the chart at extreme aspect ratios', async ({ page, isMobile }) => {
  const width = isMobile ? 568 : 2560;
  const height = isMobile ? 320 : 1080;
  await page.setViewportSize({ width, height });
  await page.goto('/.ats/');
  await page.locator('#map-expand').click();
  for (let i = 0; i < 2; i++) await page.locator('#map-plus').click();
  for (const direction of [1, -1]) {
    await page.mouse.move(width * .48, height * .45);
    await page.mouse.down();
    await page.mouse.move(width * (.5 + direction * .43), height * (.5 + direction * .3), { steps: 5 });
    await page.mouse.up();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const labels = await page.locator('.marker-name').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
    expect(labels).toHaveLength(3);
    for (const { left, right, top, bottom } of labels) {
      expect(left).toBeGreaterThanOrEqual(0);
      expect(right).toBeLessThanOrEqual(width);
      expect(top).toBeGreaterThan(55);
      expect(bottom).toBeLessThan(height - 45);
    }
  }
});

test('selections cycle independently of WebGL availability', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return /webgl/.test(type) ? null : original.call(this, type, ...args);
    };
  });
  await page.goto('/.ats/');
  await expect(page.locator('body')).toHaveClass(/star-map-fallback/);
  const articles = page.locator('.map-selection a:visible');
  await expect(articles).toHaveCount(3);
  const first = await articles.allTextContents();
  await page.locator('#map-shuffle').click();
  await expect(articles).toHaveCount(3);
  (await articles.allTextContents()).forEach((text, index) => expect(text).not.toBe(first[index]));
  await articles.first().click();
  await expect(page).toHaveURL(/arknights-stories\.html#[\w-]+/);
  await expect(page.locator('article:target, section:target')).toBeInViewport();
});

test('the three world cards, world covers and reading desk keep working without scripts', async ({ browser }, testInfo) => {
  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL, javaScriptEnabled: false, viewport: testInfo.project.use.viewport });
  const page = await context.newPage();
  try {
    for (const world of worlds) {
      await page.goto('/.ats/');
      const link = page.locator('.world-card[data-system="' + world + '"]');
      await expect(link).toBeVisible();
      await link.click();
      await expect(page.locator('h1')).toBeVisible();
      await expect(page.locator('.cover-paths a').first()).toHaveAttribute('href', './' + world + '-chronicle.html');
      await expect(page.locator('.reading-paths a')).toHaveCount(3);
    }
    await page.goto('/.ats/library.html');
    await expect(page.locator('[data-reading-start]')).toHaveCount(3);
    await expect(page.locator('[data-reading-start]').first()).toBeVisible();
  } finally { await context.close(); }
});

test('saved worlds resolve on demand and removing a final bookmark never affects another shelf', async ({ page }) => {
  const fetched = [];
  page.on('request', request => {
    const match = new URL(request.url()).pathname.match(/\/data\/(arknights|wh40k|ff14)\.json$/);
    if (match) fetched.push(match[1]);
  });
  await page.goto('/.ats/about.html');
  await page.evaluate(({ worlds, routes }) => {
    worlds.forEach((world, index) => localStorage.setItem('ats.' + world + '.reader.bookmarks.v1', JSON.stringify([routes[index]])));
    localStorage.setItem('ats.ff14.reader.progress.v1', JSON.stringify({ mainline: { eventId: 'ff14-001' } }));
  }, { worlds, routes });
  await page.goto('/.ats/library.html');
  const desks = page.locator('[data-reading-home]');
  await expect(desks.locator('summary')).toHaveText([/1 条书签/, /1 条书签/, /1 处阅读位置 · 1 条书签/]);
  expect(fetched).toEqual([]);
  await expect(page.locator('.reading-home-list')).toHaveCount(0);
  for (const i of [1, 0, 2]) {
    const desk = desks.nth(i);
    await desk.locator('summary').click();
    const link = desk.locator('.reading-home-bookmarks a');
    await expect(link).toHaveAttribute('href', new RegExp(worlds[i] + '-chronicle\\.html#' + routes[i] + '$'));
    expect(fetched).toEqual(['wh40k', 'arknights', 'ff14'].slice(0, [1, 0, 2].indexOf(i) + 1));
  }
  await desks.first().locator('[data-reading-home-remove]').press('Enter');
  await expect(page.locator('#shelf-arknights [data-reading-start]')).toBeFocused();
  await expect(page.locator('#shelf-arknights [data-reading-empty]')).toBeVisible();
  await expect(desks.nth(1).locator('.reading-home-bookmarks a')).toBeVisible();
  await desks.last().locator('.reading-home-positions a').click();
  await expect(page.locator('#ff14-001')).toBeFocused();
  await page.goBack();
  await expect(page.locator('#shelf-arknights [data-reading-empty]')).toBeVisible();
  await expect(desks.last().locator('summary')).toContainText('1 条书签');
});

test('blocked storage leaves the reading desk usable and spoiler controls temporary', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('storage denied'); } }));
  await page.goto('/.ats/library.html');
  await expect(page.locator('[data-reading-empty]')).toHaveText(Array(3).fill('浏览器暂时无法读取本地记录。'));
  await expect(page.locator('[data-reading-start]').first()).toBeVisible();
  await page.goto('/.ats/search.html?q=水月');
  await expect(page.locator('.search-excerpt').first()).toBeVisible();
  await page.locator('#hide-excerpt').check();
  await expect(page.locator('.search-excerpt:visible')).toHaveCount(0);
  await expect(page.locator('#search-spoilers')).toContainText('仅在本页生效');
  await expect(page.locator('.search-result-link').first()).toBeVisible();
});

test('spoiler preferences stay synchronized across search and a live reader', async ({ page, context }) => {
  await page.goto('/.ats/search.html?q=临光姐妹');
  const preference = page.locator('#hide-excerpt');
  await expect(page.locator('.search-excerpt').first()).toBeVisible();
  const reader = await context.newPage();
  try {
    await reader.goto('/.ats/arknights-chronicle.html#evt-375');
    await expect(reader.locator('#evt-375')).toBeFocused();
    await reader.locator('.reader-tools summary').first().click();
    await reader.getByLabel('正文字号', { exact: true }).selectOption('large');
    await preference.check();
    await expect(page.locator('.search-excerpt:visible, .search-story > span:visible')).toHaveCount(0);
    await expect(reader.getByLabel('剧情正文', { exact: true })).toHaveValue('titles');
    await expect(reader.getByLabel('正文字号', { exact: true })).toHaveValue('large');
    await page.reload();
    await expect(preference).toBeChecked();
    await expect(page.locator('.search-result-link').first()).toBeVisible();
    await expect(page.locator('.search-excerpt:visible')).toHaveCount(0);
    await reader.getByLabel('剧情正文', { exact: true }).selectOption('full');
    await expect(page.locator('.search-excerpt').first()).toBeVisible();
  } finally { await reader.close(); }
});

test('an unavailable reader chunk leaves navigation and a recoverable retry', async ({ page }) => {
  const reader = '**/js/chunks/ff14-reader-*.js';
  await page.route(reader, route => route.abort());
  await page.goto('/.ats/ff14-chronicle.html#ff14-001');
  await expect(page.getByRole('alert')).toContainText('未能加载');
  await expect(page.locator('#nav')).toHaveClass(/nav-enhanced/);
  await page.unroute(reader);
  await page.getByRole('button', { name: '重新加载', exact: true }).click();
  await expect(page.locator('#ff14-001')).toBeFocused();
  await expect(page.locator('#archive-load-error')).toBeHidden();
});

test('the static topic index and section links respect consent and preserve focus', async ({ page }) => {
  const fetched = [];
  page.on('request', request => {
    if (/\/data\/arknights[^/]+\.json|\/data\/arknights\.json/.test(request.url())) fetched.push(request.url());
  });
  await page.goto('/.ats/arknights-integrated-strategies.html');
  await expect(page.locator('.is-index-card')).toHaveCount(7);
  await expect(page.locator('.is-index-hero')).toContainText('29 个结局');
  expect(fetched).toEqual([]);
  await page.goto('/.ats/arknights-is-phantom.html#topic-paths');
  const accept = page.locator('[data-spoiler-accept]');
  await expect(accept).toBeFocused();
  await expect(page.locator('[data-topic-content]')).toHaveAttribute('inert', '');
  await accept.press('Enter');
  const active = page.locator('.topic-sections a[aria-current="location"]');
  const paths = page.locator('#topic-paths');
  await expect(paths).toBeFocused();
  await expect(active).toHaveText('路线');
  await expect(page.locator('#nav-mobile-menu')).toHaveAttribute('inert', '');
  await expect(page.locator('#nav')).not.toHaveAttribute('inert', '');
  await page.locator('.topic-sections a[href="#topic-endings"]').click();
  await expect(active).toHaveText('结局');
  const bar = await page.locator('.topic-sections').boundingBox();
  expect((await page.locator('#topic-endings').boundingBox()).y).toBeGreaterThanOrEqual(bar.y + bar.height - 1);
  await page.goBack();
  await expect(active).toHaveText('路线');
  await page.reload();
  await expect(paths).toBeFocused();
  await expect(page.locator('#ark-spoiler-gate')).toBeHidden();
});

test('the script-free topic requires an intentional reveal and keeps cross-world navigation', async ({ browser, isMobile }, testInfo) => {
  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL, javaScriptEnabled: false, viewport: testInfo.project.use.viewport });
  const page = await context.newPage();
  try {
    await page.goto('/.ats/arknights-is-ceobe.html');
    const topic = page.locator('.is-topic-noscript');
    await expect(topic).toBeVisible();
    await expect(topic.locator('article').first()).toBeHidden();
    await topic.locator('> summary').click();
    await expect(topic.locator('article').first()).toBeVisible();
    await expect(topic.locator('article')).toHaveCount(3);
    if (isMobile) {
      await page.locator('.nav-fallback summary').click();
      await page.locator('.nav-fallback a[href="./ff14.html"]').click();
    } else {
      await page.locator('.nav-worlds-trigger').focus();
      await page.locator('#nav-worlds-menu a[href="./ff14.html"]').click();
    }
    await expect(page).toHaveURL(/ff14\.html$/);
  } finally { await context.close(); }
});

test('faction filters and the numbered map use published records without fetching the entire world', async ({ page }) => {
  const data = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname.includes('/data/')) data.push(request.url());
  });
  await page.goto('/.ats/wh40k-factions.html');
  await expect(page.locator('#archive-load-error')).toBeHidden();
  await expect(page.locator('.wh-faction-card:visible')).toHaveCount(9);
  await page.locator('[data-faction-filter="warp"]').click();
  await expect(page.locator('.wh-faction-card:visible')).toHaveCount(1);
  await page.locator('.wh-faction-trigger:visible').press('Enter');
  const chaos = require('../src/_data/wh40kCatalog')().factions.find(faction => faction.id === 'chaos');
  const links = page.locator('#chaos-detail .wh-record-links a:visible');
  await expect(links).toHaveCount(chaos.recordIds.length);
  expect(await links.evaluateAll(items => items.map(item => item.hash.slice(1)))).toEqual(chaos.recordIds);
  await page.reload();
  await expect(page.locator('.wh-faction-card.is-open strong').first()).toHaveText('混沌诸军');
  await page.locator('[data-faction-filter="humanity"]').click();
  await expect(page).not.toHaveURL(/faction=/);
  await page.goto('/.ats/wh40k-war-zones.html');
  const points = page.locator('.wh-zone-point');
  await expect(points).toHaveCount(6);
  for (const box of await points.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()))) {
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  const point = points.last();
  await point.press('Enter');
  await expect(point).toHaveAttribute('aria-pressed', 'true');
  const card = page.locator('.wh-zone-card.is-active');
  await expect(card.locator('.wh-zone-trigger strong')).toHaveText('帕里亚节点');
  await expect(card.locator('.wh-zone-trigger')).toBeFocused();
  await card.locator('.wh-return-map').click();
  await expect(point).toBeFocused();
  await page.reload();
  await expect(card.locator('.wh-zone-source')).toBeVisible();
  await card.locator('.wh-zone-trigger').click();
  await expect(page.locator('.wh-zone-card.is-active')).toHaveCount(0);
  await page.goto('/.ats/wh40k-war-zones.html#armageddon');
  await expect(card.locator('.wh-zone-trigger strong')).toHaveText('阿米吉多顿');
  expect(data).toEqual([]);
});

for (const [catalog, parameter, id] of [['journeys', 'journey', 'dawntrail'], ['reflections', 'reflection', 'reflection-1']]) {
  test('the ' + catalog + ' selection is keyboard accessible and survives navigation and reload', async ({ page, isMobile }) => {
    await page.goto('/.ats/ff14-' + catalog + '.html');
    const selector = '[data-' + parameter + '-id]';
    const buttons = page.locator(selector);
    const selected = page.locator('[data-' + parameter + '-id="' + id + '"]');
    const panel = page.locator('#' + id);
    await buttons.first().press('ArrowRight');
    await expect(buttons.nth(1)).toBeFocused();
    await expect(buttons.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await page.goBack();
    await expect(buttons.first()).toHaveAttribute('aria-pressed', 'true');
    await selected.click();
    await expect(panel).toBeVisible();
    await expect(panel.locator('h2')).toBeInViewport();
    if (isMobile) {
      await expect(panel.locator('h2')).toBeFocused();
      await page.locator('.ff-back-to-picker').click();
      await expect(selected).toBeFocused();
    }
    await page.reload();
    await expect(selected).toHaveAttribute('aria-pressed', 'true');
    await expect(panel.locator('h2')).toBeInViewport();
    await expect(panel.locator('a[href^="./ff14-chronicle.html#"]').first()).toBeVisible();
  });
}

for (const [world, id, directory] of [
  ['arknights', 'evt-375', '.ark-reader-index'],
  ['wh40k', 'wh-118', '.wh-reader-rail-list'],
  ['ff14', 'ff14-337', '.ff-reader-directory'],
]) {
  test(world + ' opens a late record with its own chapter in view', async ({ page, isMobile }) => {
    const target = page.locator('#' + (world === 'wh40k' ? 'reader-' : '') + id);
    const selected = page.locator(directory + ' [aria-current="location"]');
    for (const viewport of [page.viewportSize(), isMobile ? { width: 820, height: 390 } : { width: 900, height: 900 }]) {
      await page.setViewportSize(viewport);
      await page.goto('/.ats/' + world + '-chronicle.html#' + id);
      await expect(target).toBeFocused();
      await expect(target).toBeInViewport();
      await expect(selected).toHaveCount(1);
      // Narrow layouts can put the full directory above the article. The
      // chapter must be visible inside that directory without moving the page.
      await expect.poll(() => selected.evaluate((item, selector) => {
        const list = item.closest(selector);
        const bounds = list.getBoundingClientRect();
        const rect = item.getBoundingClientRect();
        return rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1 &&
          rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1;
      }, directory)).toBe(true);
      if (!isMobile && (world === 'wh40k' || world === 'ff14')) await expect(selected).toBeInViewport();
      if (world === 'arknights') {
        const names = await page.locator('.ark-reader-story-nav').evaluateAll(nodes => nodes.map(n => n.getAttribute('aria-label')));
        expect(names.length).toBeGreaterThan(1);
        expect(new Set(names).size).toBe(names.length);
      }
      expect(new URL(page.url()).hash).toBe('#' + id);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  });
}

test('the FFXIV toolbar keeps chapters, branches and reading settings within reach', async ({ page, isMobile }) => {
  await page.goto('/.ats/ff14-chronicle.html#ff14-323');
  await expect(page.locator('#ff14-323')).toBeFocused();
  const branches = page.locator('.ff-reader-branches');
  expect(await branches.evaluate(nav => nav.scrollWidth <= nav.clientWidth)).toBe(true);
  const tools = page.locator('.reader-tools');
  const summary = tools.locator('summary');
  await expect(summary).toBeInViewport();
  await summary.click();
  await expect(tools).toHaveAttribute('open', '');
  await summary.press('Escape');
  await expect(tools).not.toHaveAttribute('open');
  await expect(summary).toBeFocused();
  await expect(page).toHaveURL(/#ff14-323$/);
  const jump = page.getByRole('combobox', { name: '跳转章节' });
  if (isMobile) {
    await expect(jump).toBeInViewport();
    await jump.selectOption({ index: 0 });
    await expect(page.locator('#ff14-001')).toBeFocused();
    await expect(page).toHaveURL(/#ff14-001$/);
    await expect(jump).toHaveValue('ff14-001');
  } else {
    await expect(jump).toBeHidden();
  }
});

test('Warhammer keeps the next chapter and its directory reachable in landscape', async ({ page, isMobile }) => {
  await page.setViewportSize(isMobile ? { width: 820, height: 390 } : { width: 960, height: 710 });
  await page.goto('/.ats/wh40k-chronicle.html#wh-017');
  await expect(page.locator('#reader-wh-017')).toBeFocused();
  await page.getByRole('button', { name: '下一章', exact: true }).click();
  await expect(page.locator('#wh-reader-title')).toBeInViewport();
  if (isMobile) {
    await page.getByRole('button', { name: '章节目录与阅读设置' }).click();
    await expect(page.locator('.reader-tools summary')).toBeFocused();
    await expect(page.locator('.reader-tools summary')).toBeInViewport();
  } else {
    await expect(page.locator('.wh-reader-rail-list [aria-current]')).toBeInViewport();
  }
  await expect(page.locator('.wh-reader-rail-list [aria-current]')).toHaveText('古圣与网道');
});

test('story stops, war zones and selectable journeys open the corresponding dossiers', async ({ page }) => {
  await page.goto('/.ats/');
  const dialog = page.locator('#galaxy-detail');
  await page.locator('#marker-arknights').click();
  await expect(dialog.locator('.trail-stops a')).toHaveCount(6);
  await expect(dialog.locator('.zone-roster')).toBeHidden();
  await dialog.getByRole('link', { name: /临光姐妹/ }).click();
  await expect(page).toHaveURL(/arknights-stories\.html#nearl$/);
  await expect(page.locator('#nearl .story-spoiler')).not.toHaveAttribute('open', '');

  await page.goto('/.ats/');
  await page.locator('#marker-wh40k').click();
  await expect(dialog.locator('.zone-roster a')).toHaveCount(6);
  await dialog.getByRole('link', { name: /纳赫蒙德走廊/ }).click();
  await expect(page.locator('#nachmund-gauntlet .wh-zone-trigger')).toHaveAttribute('aria-expanded', 'true');

  await page.goto('/.ats/');
  await page.locator('#marker-ff14').click();
  const link = dialog.locator('.voyage-switch a:visible');
  const next = dialog.getByRole('button', { name: '下一段旅途' });
  await expect(dialog.locator('.voyage-switch a')).toHaveCount(8);
  await expect(link).toContainText('陨落之前');
  await dialog.getByRole('button', { name: '上一段旅途' }).click();
  await expect(link).toContainText('金曦之遗辉');
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(link).toContainText('陨落之前');
  await page.keyboard.press('Enter');
  await expect(link).toContainText('重生之境');
  await page.keyboard.press('Escape');
  await page.locator('#marker-arknights').click();
  await expect(dialog.locator('.voyage-switch')).toBeHidden();
  await page.keyboard.press('Escape');
  await page.locator('#marker-ff14').click();
  await expect(link).toContainText('重生之境');
  await expect(dialog.locator('.voyage-steps .lit')).toHaveCount(1);
  await link.click();
  await expect(page.locator('#reborn')).toBeVisible();
});
