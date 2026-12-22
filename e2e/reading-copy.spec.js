const { test, expect } = require('@playwright/test');
const copy = require('../src/_data/readingCopy');

test.beforeEach(async ({ page }) => {
  await page.route('https://fonts.loli.net/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
});

test('the discovery links follow the selected world, even after clearing a query', async ({ page }) => {
  await page.goto('/.ats/search.html');
  const input = page.getByRole('searchbox');
  await expect(input).toBeEnabled();
  for (const world of ['all', 'arknights', 'wh40k', 'ff14']) {
    const control = page.locator('input[name="world"][value="' + world + '"]');
    await control.locator('..').click();
    const group = page.locator('[data-search-scope="' + world + '"]');
    await expect(group).toBeVisible();
    await expect(page.locator('[data-search-scope]:visible')).toHaveCount(1);
    const links = group.locator('a');
    await expect(links).toHaveCount(4);
    for (const link of await links.all()) {
      const term = await link.getAttribute('data-search-query');
      await link.click();
      await expect(input).toHaveValue(term);
      await expect(page.locator('.search-result').first()).toBeVisible();
      const url = new URL(page.url());
      expect(url.searchParams.get('q')).toEqual(term);
      expect(url.searchParams.get('world') || 'all').toEqual(world);
      if (world !== 'all') await expect(page.locator('.search-result:not([data-world="' + world + '"])')).toHaveCount(0);
      await page.locator('.search-clear').click();
      await expect(control).toBeChecked();
      await expect(group).toBeVisible();
      await expect(page.locator('.search-result')).toHaveCount(0);
    }
  }
});

test('search, the chapter heading and its sources agree on the date of the island survey', async ({ page, isMobile }) => {
  await page.goto('/.ats/search.html?q=北洋群岛&world=ff14');
  const result = page.locator('.search-result').filter({ has: page.locator('[href$="#ff14-060"]') });
  await expect(result.locator('.search-excerpt')).toHaveText('萨雷安魔法大学的研究团队开始对北洋群岛的各岛屿进行大规模的地脉调查。');
  await expect(result.locator('.search-excerpt mark')).toHaveText('北洋群岛');
  await expect(result.locator('.search-result-meta')).toContainText('第六星历600年');
  const link = result.locator('.search-result-link');
  await expect(link).toHaveText(copy['ff14-060'].readingTitle);
  await link.click();
  await expect(page.locator('#ff14-060 h3')).toHaveText(copy['ff14-060'].readingTitle);
  await expect(page.locator('#ff14-060 .ff-reader-event-date')).toHaveText('第六星历600年');
  if (isMobile) await page.locator('#ff14-060 .ff-notes-toggle').click();
  const notes = page.locator(isMobile ? '.ff-notes-body' : '.ff-reader-context');
  await expect(notes).toContainText('第六星历600年');
  await expect(notes.locator('.ff-reader-source').first()).toHaveAttribute('href', /ff14\.huijiwiki\.com/);
});

test('FFXIV manuscript separates headings, credits and expandable source menus', async ({ page }) => {
  await page.goto('/.ats/ff14-chronicle.html#ff14-247');
  const record = page.locator('#ff14-247');
  await expect(record.locator('.ff-reader-prose h4')).toHaveText('参考资料');
  await expect(record.locator('.ff-reader-prose > p').last()).toContainText('Shinwaryu');
  const details = record.locator('.ff-reader-source-notes');
  await expect(details.locator('p').first()).toBeHidden();
  await details.locator('summary').click();
  await expect(details.locator('p').first()).toBeVisible();
  const saint = page.locator('#ff14-073 + #ff14-074');
  await expect(saint.locator('.ff-reader-event-date')).toHaveText('第六星历817年');
  await expect(saint.locator('[data-reader-target="ff14-070"]')).toHaveText('当年迎战尼德霍格的龙骑士');
  await expect(page.locator('#ff14-201 .ff-reader-copy-note')).toContainText(/1557年.*1562年/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('Terra chapter guide and corrected month ranges reach the reader and saved reading', async ({ page, isMobile }) => {
  await page.goto('/.ats/arknights-chronicle.html#evt-543');
  await expect(page.locator('#evt-543 h3')).toHaveText(copy['evt-543'].readingTitle);
  await expect(page.locator('#evt-543 .ark-reader-record-date')).toHaveText(copy['evt-543'].readingDate);
  const sources = page.locator('.ark-reader-context-panel');
  if (isMobile) await sources.locator('summary').click();
  await expect(sources.getByRole('heading', { name: '日期校注' })).toBeVisible();
  await expect(sources).toContainText(copy['evt-543'].readingNote);
  await expect(page.locator('.ark-reader-content')).not.toContainText(copy['evt-543'].readingNote);
  if (isMobile) await sources.locator('summary').click();
  await expect(page.locator('#evt-543 .ark-reader-record-description > p')).toHaveText([
    '凯尔希对博士的大脑先后进行了七次扫描，接受了对方失忆的事实。',
    '罗德岛在荒地上遇到天灾。在博士指挥下，罗德岛平安驶过天灾区。',
    '博士特别批准新干员艾雅法拉加入行动部门。',
  ]);
  await expect(page.locator('.ark-reader-chapter-head h2').first()).toHaveText('石棺之外');
  await expect(page.locator('#evt-126 .ark-reader-record-description')).toContainText('审判官');
  await page.locator('#ark-reader .reader-tools > summary').click();
  await page.getByRole('button', { name: '收藏当前记录', exact: true }).click();
  await page.goto('/.ats/library.html');
  const group = page.locator('[data-reading-home="arknights"]');
  const summary = group.locator('summary').first();
  if (!await group.evaluate(node => node.open)) await summary.click();
  const bookmark = group.locator('.reading-home-bookmarks a[href$="#evt-543"]');
  await expect(bookmark).toContainText(copy['evt-543'].readingTitle);
  await expect(bookmark).toContainText(copy['evt-543'].readingDate);
});

test('Black Rose presents the two timelines and preserves the link back from the memoir', async ({ page }) => {
  await page.goto('/.ats/ff14-chronicle.html#ff14-l-022');
  const blackRose = page.locator('#ff14-l-022');
  await expect(blackRose.locator('.ff-reader-prose > p')).toHaveCount(3);
  await expect(blackRose.locator('.ff-reader-prose')).toContainText(/第八灵灾.*芝诺斯/s);
  await expect(blackRose.locator('[data-reader-target]')).toHaveCount(5);
  await blackRose.locator('[data-reader-target="ff14-a-029"]').click();
  await expect(page.locator('#ff14-a-029 h3')).toHaveText('第八灵灾叙事录');
  await page.goBack();
  await expect(blackRose).toBeFocused();
  await expect(blackRose).toBeInViewport();
  await expect(page).toHaveURL(/#ff14-l-022$/);
});

test('an older Sixth Era link can visit a recovered year and return to the exact passage', async ({ page }) => {
  await page.goto('/.ats/ff14-chronicle.html#ff14-060');
  const origin = page.locator('#ff14-060');
  await expect(origin).toBeFocused();
  await origin.getByRole('button', { name: '回看魔法大学的来历' }).click();
  const university = page.locator('#ff14-year-0432');
  await expect(university).toBeFocused();
  await expect(university.locator('h3')).toHaveText('萨雷安魔法大学的创立');
  await expect(university.locator('.ff-reader-event-date')).toHaveText('第六星历432年');
  // Focusing a passage can precede the browser restoring an outdated scroll offset.
  const saved = () => page.evaluate(() =>
    JSON.parse(localStorage.getItem('ats.ff14.reader.progress.v1') || '{}').mainline?.eventId);
  await expect.poll(saved).toBe('ff14-year-0432');
  await page.locator('.ff-reader-return button').click();
  await expect.poll(saved).toBe('ff14-060');
  await expect(origin).toBeFocused();
  await expect(origin).toBeInViewport();
  await expect(origin).toHaveClass(/\bis-reading\b/);
  await expect(page).toHaveURL(/#ff14-060$/);
  await page.goForward();
  await expect.poll(saved).toBe('ff14-year-0432');
  await expect(university).toBeInViewport();
  await page.goBack();
  await expect.poll(saved).toBe('ff14-060');
  await expect(origin).toBeInViewport();
  await expect(page).toHaveURL(/#ff14-060$/);
});

test('the date disagreement and the new entries remain readable without scripts', async ({ browser }, testInfo) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: testInfo.project.use.viewport });
  try {
    const page = await context.newPage();
    await page.route('https://fonts.loli.net/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
    await page.goto(testInfo.project.use.baseURL + '/.ats/ff14-chronicle.html#ff14-201');
    await expect(page.locator('#ff14-201')).toBeInViewport();
    await expect(page.locator('#ff14-201')).toContainText(/1557年.*英文版.*1562年/);
    await expect(page.locator('#ff14-206')).toContainText('六年前');
    await page.locator('#ff14-123 a[href="#ff14-year-1289"]').focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#ff14-year-1289$/);
    await expect(page.locator('#ff14-year-1289')).toBeInViewport();
    await expect(page.locator('#ff14-year-1289')).toBeFocused();
    const year = await page.locator('#ff14-year-1289 time').boundingBox();
    const nav = await page.locator('nav').first().boundingBox();
    expect(year.y).toBeGreaterThanOrEqual(nav.y + nav.height);
    await expect(page.locator('#ff14-year-1289 time')).toHaveText('第六星历1289年');
  } finally {
    await context.close();
  }
});

test('pasted titles keep their punctuation and lead to the original record', async ({ page }) => {
  await page.goto('/.ats/search.html');
  const query = page.getByRole('searchbox');
  await expect(query).toBeEnabled();
  const previous = require('../src/editorial/previous-titles.json');
  for (const [id, title] of Object.entries(previous)) {
    await query.fill(title);
    await query.press('Enter');
    // A current and an earlier title can share one result. Check the exact record within it.
    const hit = page.locator(`:is(.search-result,.search-companion):has(> h2 > .search-result-link[href$="#${id}"])`);
    await expect(hit.locator(':scope > .search-match-location')).toContainText('旧标题');
    await expect(hit.locator(':scope > .search-excerpt')).toContainText(title);
    if (id === 'ff14-326' || id === 'wh-111' || id === 'wh-010') {
      await expect(page.locator('.search-result-link').first()).toHaveAttribute('href', new RegExp('#' + id + '$'));
    }
  }
  await query.fill(previous['ff14-336']);
  await query.press('Enter');
  await page.locator('.search-result-link[href$="#ff14-336"]').click();
  await expect(page.locator('#ff14-336')).toBeFocused();
  await page.goBack();
  await expect(query).toHaveValue(previous['ff14-336']);
  await query.fill('6152.31米');
  await query.press('Enter');
  const flight = page.locator('.search-result-link[href$="#evt-259"]');
  await expect(flight).toContainText('6152.31');
  await expect(page.locator('.search-results')).not.toContainText('6152 点 31');
  await flight.click();
  await expect(page).toHaveURL(/#evt-259$/);
});

test('the earlier title finds both parts of the Dawntrail finale and opens part two', async ({ page }) => {
  await page.goto('/.ats/search.html?world=ff14');
  const query = page.getByRole('searchbox');
  await expect(query).toBeEnabled();
  await query.fill('向天之路');
  await query.press('Enter');
  const results = page.locator('.search-result-link');
  await expect(results).toHaveCount(5);
  expect(await results.evaluateAll(links => links.map(link => link.hash).sort())).toEqual([
    '#ff14-337', '#ff14-338', '#ff14-399', '#ff14-400', '#ff14-401',
  ]);
  await expect(page.locator('#search-status')).toContainText('向天之路 → 天际的行路');
  await expect(results.filter({ hasText: '天际的行路·第一部' })).toHaveCount(1);
  await page.locator('.search-result-link[href$="#ff14-338"]').click();
  await expect(page.locator('#ff14-338')).toBeFocused();
  await expect(page.locator('#ff14-338 h3')).toHaveText('天际的行路·第二部');
  await expect(page.locator('#ff14-338 .ff-reader-prose')).toContainText('大至日');
});
