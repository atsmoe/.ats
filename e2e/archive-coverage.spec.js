const { test, expect } = require('@playwright/test');
const index = require('../src/_data/ff14Index');
const work = '直到大地变成一颗酸橙';

test.beforeEach(async ({ page }) => {
  await page.route('https://fonts.loli.net/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
});

test('Terra work and stage filters survive reader navigation and a shared URL', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/.ats/arknights-chronicle.html');
  const select = page.locator('.ark-work-select');
  await select.selectOption(work);
  const links = page.locator('.ark-record-matches a');
  await expect(links).toHaveCount(9);
  await page.locator('#ark-lookup').fill('TO-1');
  await expect(links).toHaveCount(4);
  const params = new URL(page.url()).searchParams;
  expect(params.get('work')).toBe(work);
  expect(params.get('q')).toBe('TO-1');
  await page.reload();
  await expect(select).toHaveValue(work);
  await expect(links).toHaveCount(4);
  await links.filter({ hasText: '雷姆必拓大断连' }).click();
  await expect(page.locator('#evt-919')).toBeFocused();
  if (isMobile) await page.locator('.ark-reader-context-panel summary').click();
  const related = page.locator('.ark-work-link').filter({ hasText: work });
  await expect(related).toBeVisible();
  await related.click();
  await expect(links).toHaveCount(9);
  await expect(page.locator('#ark-lookup')).toHaveValue('');
  await page.locator('.ark-clear').click();
  await expect(select).toHaveValue('');
  expect(new URL(page.url()).searchParams.has('work')).toBe(false);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('a war zone keeps earlier campaigns apart from the latest dispatch', async ({ page }) => {
  await page.goto('/.ats/wh40k-war-zones.html?zone=armageddon#armageddon');
  await expect(page.locator('.wh-zone-history')).toHaveCount(6);
  const zone = page.locator('#armageddon-details');
  await expect(zone.locator(':scope > a[href*="wh40k-chronicle"]')).toHaveCount(1);
  await expect(zone.locator(':scope > a[href$="#wh-115"]')).toBeVisible();
  const history = zone.locator('details');
  await history.locator('summary').click();
  expect(await history.locator('a').evaluateAll(links => links.map(link => link.hash))).toEqual([
    '#wh-167', '#wh-173', '#wh-179',
  ]);
  await history.locator('a[href$="#wh-173"]').click();
  await expect(page.locator('#reader-wh-173')).toBeFocused();
  await expect(page.locator('#reader-wh-173')).toBeInViewport();
  await page.goBack();
  await expect(zone).toBeVisible();
});

test('a name moves between full text, the subject index and a readable scene', async ({ page }) => {
  await page.goto('/.ats/search.html?world=ff14&q=小红猫');
  const link = page.locator('.search-index');
  await expect(link).toBeVisible();
  await expect(page.locator('.search-result-link[href$="#ff14-l-087"]')).toBeVisible();
  await link.click();
  const field = page.locator('#ff-lookup-q');
  await expect(field).toHaveValue('小红猫');
  const visible = page.locator('.ff-index-read:visible');
  await expect(visible).toHaveCount(2);
  await visible.filter({ hasText: '古·拉哈·提亚' }).click();
  await expect(page.locator('#ff14-l-087')).toBeInViewport();
  await expect(page.locator('#ff14-l-087')).toContainText('水晶公');
  await page.goBack();
  await expect(field).toHaveValue('小红猫');
  await field.fill('水晶都');
  await page.getByLabel('只看有编年链接的题名').check();
  await page.locator('label').filter({ hasText: /^地理$/ }).click();
  await expect(visible).toHaveCount(1);
  await page.reload();
  await expect(page.getByLabel('只看有编年链接的题名')).toBeChecked();
  await expect(visible).toHaveAttribute('href', './ff14-chronicle.html#ff14-l-029');
  await field.fill('无此题名123');
  await expect(page.locator('#ff-index-status')).toContainText('没找到');
  await page.getByRole('button', { name: '清除', exact: true }).click();
  await expect(page.locator('#ff-index-status')).toContainText(String(index.count));
  await expect(field).toHaveValue('');
  await expect(page.locator('#ff-lookup [name="category"]').first()).toBeChecked();
  await expect(page.getByLabel('只看有编年链接的题名')).not.toBeChecked();
  expect(new URL(page.url()).search).toBe('');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('the new Fourth World route opens the story, with navigation back to the selected world', async ({ page }) => {
  await page.goto('/.ats/ff14-reflections.html?reflection=reflection-4#reflection-4');
  const fourth = page.locator('#reflection-4');
  await expect(fourth).toContainText('无名浮岛');
  await fourth.locator('a[href$="#ff14-401"]').click();
  await expect(page.locator('#ff14-401')).toBeInViewport();
  await expect(page.locator('#ff14-401')).toContainText('维斯纳');
  await page.goBack();
  await expect(fourth).toBeVisible();
});

test('static readers and FF subject links are available without scripting', async ({ browser }, testInfo) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: testInfo.project.use.viewport });
  try {
    const page = await context.newPage();
    await page.route('https://**', route => route.abort());
    const base = testInfo.project.use.baseURL + '/.ats/';
    await page.goto(base + 'ff14-index.html');
    await expect(page.locator('#ff-lookup')).toBeHidden();
    await expect(page.locator('.ff-index-read')).toHaveCount(index.linked);
    await page.locator('a[href$="#ff14-l-083"]').click();
    await expect(page.locator('#ff14-l-083')).toBeInViewport();
    await expect(page.locator('#ff14-l-083')).toContainText('上路客店');
    await page.goto(base + 'arknights-chronicle.html#evt-919');
    await expect(page.locator('#evt-919')).toContainText(work);
    await expect(page.locator('#evt-919 a[href*="TO-1"]').first()).toBeVisible();
    await page.goto(base + 'wh40k-war-zones.html#armageddon');
    await page.locator('#armageddon .wh-zone-history summary').click();
    await expect(page.locator('#armageddon .wh-zone-history a[href$="#wh-179"]')).toBeVisible();
  } finally {
    await context.close();
  }
});
