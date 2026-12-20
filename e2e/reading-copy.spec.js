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

test('a single search excerpt, its reading title and the original year note agree', async ({ page, isMobile }) => {
  await page.goto('/.ats/search.html?q=北洋群岛&world=ff14');
  const result = page.locator('.search-result').filter({ has: page.locator('[href$="#ff14-060"]') });
  await expect(result.locator('.search-excerpt')).toHaveText('萨雷安魔法大学的研究团队开始对北洋群岛的各岛屿进行大规模的地脉调查。');
  await expect(result.locator('.search-excerpt mark')).toHaveText('北洋群岛');
  const link = result.locator('.search-result-link');
  await expect(link).toHaveText(copy['ff14-060'].readingTitle);
  await link.click();
  await expect(page.locator('#ff14-060 h3')).toHaveText(copy['ff14-060'].readingTitle);
  await expect(page.locator('#ff14-060 .ff-reader-event-date')).toContainText('年份待考');
  if (isMobile) await page.locator('#ff14-060 .ff-notes-toggle').click();
  const notes = page.locator(isMobile ? '.ff-notes-body' : '.ff-reader-context');
  await expect(notes).toContainText('第六星历0年');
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
  await expect(page.locator('#ff14-073 + #ff14-074 .ff-reader-copy-note')).toContainText('接上条');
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
    '凯尔希对博士的大脑先后进行了七次扫描,接受了对方失忆的事实',
    '罗德岛在荒地上遇到天灾。在博士指挥下,罗德岛平安驶过天灾区',
    '博士特别批准新干员艾雅法拉加入行动部门',
  ]);
  await expect(page.locator('.ark-reader-chapter-head h2').first()).toHaveText('一台机器的名字');
  await expect(page.locator('#evt-126 .ark-reader-record-description')).toHaveCount(0);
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

test('the Black Rose outline points to its three independent accounts and back', async ({ page }) => {
  await page.goto('/.ats/ff14-chronicle.html#ff14-l-022');
  const outline = page.locator('#ff14-l-022');
  await expect(outline.locator('.ff-reader-prose > p')).toContainText('站方导读');
  await expect(outline.locator('[data-reader-target]')).toHaveCount(3);
  await outline.locator('[data-reader-target="ff14-a-029"]').click();
  await expect(page.locator('#ff14-a-029 h3')).toHaveText('第八灵灾叙事录');
  await page.goBack();
  await expect(outline).toBeInViewport();
  await expect(page).toHaveURL(/#ff14-l-022$/);
});
