const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.route('https://fonts.loli.net/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
});

test('pasting an archive title finds its own record before mentions', async ({page}) => {
  for (const [phrase, id] of [
    ['「伐木工」毁灭前文明', 'evt-004'], ['乌萨斯“大叛乱”', 'evt-252'],
    ['第二次建军与《阿斯塔特圣典》', 'wh-014'], ['小红猫', 'ff14-l-087'],
    ['伊修加德正教记载的「托尔丹大远征」', 'ff14-056'],
  ]) {
    await page.goto('/.ats/search.html?q=' + encodeURIComponent(phrase));
    await expect(page.locator('.search-result-link').first()).toHaveAttribute('href', new RegExp('#' + id + '$'));
  }
});

test('stage numbers match sources, including numeric ones and combined queries', async ({ page }) => {
  for (const [word, ids] of [
    ['TO-1', ['evt-897','evt-907','evt-919','evt-920']],
    ['ｔｏ－１ 雷姆必拓', ['evt-897','evt-919','evt-920']],
    ['7-20', ['evt-266']],
  ]) {
    await page.goto('/.ats/search.html?q=' + encodeURIComponent(word));
    await expect(page.locator('#search-status')).toContainText('找到 ' + ids.length + ' 条');
    expect((await page.locator('.search-result-link').evaluateAll(xs => xs.map(x => x.hash.slice(1)))).sort()).toEqual(ids);
  }
});

test('direct links survive a stalled index and a wiki-only subject has a way out', async ({page}) => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/pagefind/pagefind.js*', async route => { await gate; await route.continue(); });
  try {
    await page.goto('/.ats/search.html?q=小红猫');
    await expect(page.locator('.search-direct a').first()).toHaveAttribute('href', /#ff14-l-087$/);
    for (const term of ['水月', '水月肉鸽']) {
      await page.getByRole('searchbox').fill(term);
      const routes = page.locator('.search-direct a[href*="#if-mizuki-ending-"]');
      await expect(routes).toHaveCount(4);
      await expect(routes.first()).toContainText('平凡即是喜乐');
      await expect(routes.last()).toContainText('如星空般深蓝');
    }
    await page.getByRole('searchbox').fill('TO-1');
    await expect(page.locator('.search-direct a')).toHaveCount(4);
  } finally { release(); }
  await expect(page.locator('.search-result-link')).toHaveCount(4);
  await expect(page.locator('.search-direct')).toBeHidden();
  await page.getByRole('searchbox').fill('炼金术士行会');
  await expect(page.locator('.search-index')).toBeVisible();
  await page.locator('.search-index').click();
  await expect(page.locator('#ff-lookup-q')).toHaveValue('炼金术士行会');
});

test('Terra keeps prose visible and the reading position when switching mobile panels', async ({page}) => {
  for (const [width, height] of [[320,568],[390,844],[667,375],[844,390]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/.ats/arknights-chronicle.html#evt-919');
    const record = page.locator('#evt-919');
    await expect(record).toBeInViewport();
    const start = (await record.boundingBox()).y;
    const sources = page.locator('.ark-reader-context-panel');
    const tools = page.locator('#ark-reader .reader-tools');
    const pane = page.locator('#ark-reader-scroll');
    await sources.locator('summary').click();
    await expect(sources).toHaveAttribute('open');
    await tools.locator('summary').click();
    await expect(sources).not.toHaveAttribute('open');
    await expect(tools).toHaveAttribute('open');
    const box = await pane.boundingBox();
    expect(Math.min(box.height, height - box.y)).toBeGreaterThan(height * .22);
    await expect(record).toBeInViewport();
    if (height > width) {
      await page.setViewportSize({ width: 844, height: 390 });
      await expect(record).toBeInViewport();
      await expect(page).toHaveURL(/#evt-919$/);
      await page.setViewportSize({ width, height });
      await expect(record).toBeInViewport();
    }
    await tools.locator('summary').click();
    await expect.poll(async () => Math.abs((await record.boundingBox()).y - start)).toBeLessThan(3);
    await expect(page).toHaveURL(/#evt-919$/);
  }
});

test('the chosen armies and campaign survive a trip into the archive, refresh and sharing', async ({ page }) => {
  await page.goto('/.ats/wh40k-factions.html');
  const sides = page.locator('[data-compare-side]');
  const shared = page.locator('.wh-common-records a');
  const select = page.locator('.wh-concordance .wh-chapter-select');
  const campaign = '从第 101 圣所到达姆诺斯';
  await select.selectOption(campaign);
  await expect(shared).toHaveCount(3);
  const url = page.url();
  await shared.filter({ hasText: '短暂停火' }).click();
  await expect(page.locator('#reader-wh-174')).toBeVisible();
  await page.goBack();
  await expect(select).toHaveValue(campaign);
  await expect(shared).toHaveCount(3);
  await page.reload();
  await expect(shared).toHaveCount(3);
  await sides.first().selectOption('chaos');
  const next = page.url();
  await page.goto(url);
  await expect(select).toHaveValue(campaign);
  await page.goto(next);
  await expect(sides.first()).toHaveValue('chaos');
  await expect(select).toHaveValue('');
});

test('a name in the index opens its passage, with an option to read from the start', async ({page}) => {
  await page.goto('/.ats/ff14-index.html?q=昆图斯');
  await page.locator('.ff-index-read').filter({hasText:'昆图斯'}).click();
  const record = page.locator('#ff14-a-043');
  await expect(record.locator('mark')).toHaveText('昆图斯');
  await expect(record.locator('mark')).toBeInViewport();
  await page.getByRole('button', { name:'从本篇开头读' }).click();
  await expect(record.locator('h3')).toBeInViewport();
  await expect(page).toHaveURL(/ff14-chronicle\.html#ff14-a-043$/);
});

test('rotating the same page preserves an article, a highlighted name and a changed font', async ({ page }) => {
  const portrait = { width: 390, height: 844 };
  const landscape = { width: 844, height: 390 };
  const entry = page.locator('#ff14-a-043');
  await page.setViewportSize(portrait);
  await page.goto('/.ats/ff14-chronicle.html#ff14-a-043');
  await expect(entry.locator('h3')).toBeInViewport();
  await page.setViewportSize(landscape);
  await expect(entry.locator('h3')).toBeInViewport();
  await page.setViewportSize(portrait);
  await page.goto('/.ats/ff14-index.html?q=昆图斯');
  await page.locator('.ff-index-read:visible').filter({ hasText: '昆图斯' }).click();
  const mark = entry.locator('.ff-mention');
  await expect(mark).toBeInViewport();
  await page.setViewportSize(landscape);
  await expect(mark).toBeInViewport();
  await page.setViewportSize(portrait);
  await expect(mark).toBeInViewport();
  await page.locator('.reader-tools > summary').click();
  await page.getByLabel('正文字号', { exact: true }).selectOption('larger');
  await page.locator('.reader-tools > summary').click();
  await expect(mark).toBeInViewport();
  await expect(page).toHaveURL(/#ff14-a-043$/);
});

test('a saved passage survives a font change without overriding an explicit article link', async ({page}) => {
  const direct = '/.ats/ff14-chronicle.html#ff14-a-043';
  const record = page.locator('#ff14-a-043');
  const paragraph = record.locator('.ff-reader-prose > p').filter({ hasText: '昆图斯' }).first();
  await page.goto(direct);
  await expect(record.locator('h3')).toBeInViewport();
  await expect(async () => {
    await paragraph.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect(paragraph).toBeInViewport({ timeout: 800 });
    await expect.poll(() => page.evaluate(() =>
      Object.values(JSON.parse(localStorage.getItem('ats.ff14.reader.progress.v1') || '{}'))
        .some(row => row.eventId === 'ff14-a-043' && row.paragraph > 1)
    ), { timeout: 900 }).toBeTruthy();
  }).toPass({timeout: 4500});
  await page.goto('/.ats/library.html');
  await page.evaluate(() => localStorage.setItem('ats.reader.preferences.v1', JSON.stringify({size:'larger'})));
  const shelf = page.locator('#shelf-ff14');
  const header = shelf.locator('summary:visible').filter({ hasText: '接着读' }).first();
  if (await header.count() && await header.evaluate(x => !x.closest('details').open)) await header.click();
  await shelf.locator('a[href*="ff14-a-043"]:visible').first().click();
  await expect(paragraph).toBeInViewport();
  await page.goto(direct);
  await expect(record.locator('h3')).toBeInViewport();
  await expect(paragraph).not.toBeInViewport();
});

test('the crystal draws a journey independently of the last saved branch and the reading guide', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ats.ff14.reader.progress.v1', JSON.stringify({
    mainline: { eventId: 'ff14-326', updatedAt: 1 },
    anecdotes: { eventId: 'ff14-a-043', paragraph: 44, updatedAt: 2 },
  })));
  await page.goto('/.ats/ff14.html');
  const link = page.getByRole('link', { name: /上次读到.*所谓死去/ });
  await expect(link).toHaveAttribute('href', './ff14-chronicle.html?paragraph=44#ff14-a-043');
  await page.locator('.ff-echo-crystal').click();
  await expect(link).toBeVisible();
  await page.getByRole('link', { name: /古代人的亚马乌罗提/ }).click();
  await expect(page.locator('#ff14-010 h3')).toBeInViewport();
  await page.goto('/.ats/wh40k.html');
  await page.getByRole('link', { name: /亚瑞克在哪里/ }).click();
  await expect(page.locator('.search-result-link').first()).toBeVisible();
  expect(new URL(page.url()).searchParams.get('q')).toBe('亚瑞克');
});

test('footnotes open next to their sentence and cross-branch references return to the right entry', async ({page}) => {
  await page.goto('/.ats/ff14-chronicle.html#ff14-326');
  const entry = page.locator('#ff14-326');
  const button = entry.locator('.ff-footnote');
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(entry.locator('.ff-annotation a')).toHaveAttribute('href', 'https://weibo.com/2587269637/O2RBk1uh8');
  await button.click();
  await expect(entry.locator('.ff-annotation')).not.toBeVisible();
  await entry.locator('[data-reader-target="ff14-l-003"]').click();
  await expect(page.locator('#ff14-l-003 h3')).toBeInViewport();
  await page.goBack();
  await expect(entry.locator('h3')).toBeInViewport();
  await page.goto('/.ats/ff14-chronicle.html#ff14-034');
  await expect(page.locator('#ff14-034 .ff-notes-toggle')).toHaveText('配图 1 · 注记与来源');
});

test('Terra map pins introduce local history and keep access to all matching records', async ({page}) => {
  await page.goto('/.ats/arknights.html');
  await page.locator('.terra-survey').getByRole('link', { name: /哥伦比亚/ }).click();
  const path = page.locator('.ark-local-history:visible');
  await expect(path).toContainText('独立战争');
  await expect(path).toContainText('大选');
  await expect(page.locator('.ark-record-matches a').first()).toBeVisible();
  await path.locator('[href="#evt-136"]').click();
  await expect(page.locator('#evt-136 .ark-reader-record-description')).toContainText('税务特使');
  await page.locator('#evt-136 a[href="#evt-143"]').click();
  await expect(page.locator('#evt-143')).toBeFocused();
  await page.goto('/.ats/arknights-chronicle.html?q=哥伦比亚');
  await page.locator('.ark-work-select').selectOption({ index: 1 });
  await expect(path).toHaveCount(0);
});

test('galactic chronicle distinguishes the old draft, its correction and the cited section', async ({ page }) => {
  await page.goto('/.ats/wh40k-chronicle.html#wh-005');
  const draft = page.locator('#reader-wh-005');
  await expect(draft.locator('.wh-edition-note')).toContainText('硅基');
  await expect(draft.locator('.wh-status')).toContainText('来源争议');
  await expect(draft.locator('.wh-reader-copy')).toContainText('辅助战争与生产');
  await expect(page.locator('.wh-reader-sources a[href*="Men_of_Iron"]').first()).toBeAttached();
  await page.goto('/.ats/wh40k-chronicle.html?chapter=war#wh-075');
  await expect(page.locator('#reader-wh-075')).toContainText('灵能者');
  const section = page.locator('.wh-reader-sources a[href$="#Enslaver_Plague"]');
  await expect(section).toContainText('24–26');
  await expect(page.locator('.wh-reader-sources')).toContainText('转引');
});

test('the six fronts identify opponents, earlier engagements and survive a return', async ({page}) => {
  await page.goto('/.ats/wh40k.html');
  const controls = page.locator('.wh-frequencies button');
  for (const [i, title] of ['阿米吉多顿','死亡泥沼','维斯帕托','纳赫蒙德','泰伦战争','帕里亚'].entries()) {
    const button = controls.nth(i);
    await expect(button).toContainText(title);
    await button.click();
    await expect(page.locator('[data-report]:visible')).toContainText('人类帝国');
    await expect(page.locator('.wh-previous:visible')).toHaveAttribute('href', /#wh-\d{3}$/);
  }
  await controls.nth(3).click();
  await expect(page.locator('[data-report]:visible')).toContainText('混沌诸军');
  await page.locator('.wh-previous:visible').click();
  await expect(page.locator('#reader-wh-191')).toBeVisible();
  await page.goBack();
  await expect(controls.nth(3)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.wh-previous:visible')).toHaveAttribute('href', /#wh-191$/);
});

test('one incident groups the narrative, companion and disputed draft while retaining every old link', async ({page}) => {
  for (const [q, ids] of [['铁人叛乱', ['wh-110','wh-107','wh-005']], ['无影', ['ff14-014','ff14-l-008']],
    ['厄尔庇斯', ['ff14-012','ff14-l-046']], ['拂晓血盟', ['ff14-235','ff14-l-080']],
    ['终途的终点', ['ff14-028','ff14-331']]]) {
    await page.goto('/.ats/search.html?q=' + encodeURIComponent(q));
    const first = page.locator('.search-result').first();
    await expect(first.locator('.search-result-link')).toHaveCount(ids.length);
    expect(await first.locator('.search-result-link').evaluateAll(xs => xs.map(x => x.hash.slice(1)))).toEqual(ids);
    if (q === '铁人叛乱') await expect(first).toContainText('硅基');
    else if (q === '终途的终点') await expect(first).toContainText('终结之战过后');
    else await expect(first).toContainText('百科');
  }
});

test('a name without an article opens a local account and the relevant quest without losing the filter', async ({ page }) => {
  await page.goto('/.ats/search.html?q=炼金术士行会');
  const index = page.locator('.search-index');
  await expect(index).toContainText('简记');
  await index.click();
  await expect(page.locator('.ff-brief[open] p')).toContainText('福隆戴尔');
  const field = page.locator('#ff-lookup-q');
  await field.fill('瓦兰');
  const entry = page.locator('.ff-brief[open]');
  await expect(entry).toHaveCount(1);
  await expect(entry.locator('p')).toContainText('秦福特');
  await expect(entry.locator('a').first()).toContainText('昏暗森林的守护者');
  await page.getByLabel('只看有编年链接的题名').check();
  await expect(entry).toHaveCount(0);
  await page.getByLabel('只看有编年链接的题名').uncheck();
  await expect(entry).toHaveCount(1);
  await field.fill('死亡大地终末焦土');
  await entry.locator('a[href$="#ff14-339"]').click();
  await expect(page.locator('#ff14-339')).toBeInViewport();
  await page.goBack();
  await expect(field).toHaveValue('死亡大地终末焦土');
  await expect(entry).toHaveCount(1);
});

test('full names and their short forms find the same brief and respect the spoiler setting', async ({page}) => {
  await page.goto('/.ats/search.html?q=剑乙矢');
  const link = page.locator('.search-index');
  await expect(link).toContainText('简记');
  await expect(page.locator('#search-status')).toContainText('星海索引');
  await page.locator('#hide-excerpt').check();
  await link.click();
  const opened = page.locator('.ff-brief[open]');
  await expect(page.locator('#ff-lookup-q')).toBeVisible();
  await expect(page.locator('#ff-index-status')).toHaveText('共 1 个题名');
  await expect(opened).toHaveCount(0);
  await page.locator('.ff-brief:visible summary').click();
  await expect(opened).toContainText('多玛');
  await page.goto('/.ats/search.html?q=杰西杰伊');
  await page.locator('#hide-excerpt').uncheck();
  await expect(link).toContainText('简记');
  await link.click();
  await expect(opened).toContainText('加隆德炼铁厂');
  await page.locator('#ff-lookup-q').fill('伍尔夫尤');
  await expect(opened.locator('a.ff-quest')).toHaveAttribute('href', /Data:Quest\/65627\.json$/);
  await page.locator('#ff-lookup-q').fill('乙矢');
  await expect(opened.locator('summary')).toContainText('乙矢');

  const other = await page.context().newPage();
  await other.goto('/.ats/search.html');
  await other.locator('#hide-excerpt').check();
  await expect(opened).toHaveCount(0);
  await other.locator('#hide-excerpt').uncheck();
  await expect(opened.locator('summary')).toContainText('乙矢');
  await other.close();
});

test('mentions distinguish Doman retainers, a goddess, a father and an heir from namesakes', async ({ page }) => {
  for (const [name, id, phrase] of [
    ['家臣团', 'ff14-l-024', '多玛家臣团'],
    ['妮美雅', 'ff14-a-051', '行星神妮美雅'],
    ['布鲁菲斯', 'ff14-a-036', '「布鲁菲斯」'],
    ['加米艾尔', 'ff14-s1-003', '古恩衮'],
    ['韦尔夫森', 'ff14-l-086', '庭院'],
    ['总督府', 'ff14-l-043', '云使宫'],
  ]) {
    await page.goto('/.ats/ff14-index.html?q=' + encodeURIComponent(name));
    await page.locator('.ff-index-read:visible').filter({ hasText: name }).first().click();
    const marked = page.locator('#' + id + ' mark.ff-mention');
    await expect(marked).toBeInViewport();
    await expect(marked.locator('..')).toContainText(phrase);
  }
});

test('each narrow battle entry keeps its own citations when other records come into view', async ({ page }, info) => {
  await page.goto('/.ats/wh40k-chronicle.html#wh-075');
  const notes = page.locator('#reader-wh-075 .wh-inline-references');
  if (info.project.name === 'desktop') {
    await expect(notes).toBeHidden();
    await expect(page.locator('.wh-reader-context .wh-reader-sources')).toBeInViewport();
    await page.setViewportSize({ width: 960, height: 700 });
  }
  await notes.locator('summary').click();
  const chapter = notes.locator('a[href$="#Enslaver_Plague"]');
  await expect(chapter).toContainText('24–26');
  await expect(chapter).toBeInViewport();
  await expect(notes).toContainText('转引');
  await page.setViewportSize({ width: 667, height: 375 });
  await chapter.scrollIntoViewIfNeeded();
  await expect(chapter).toBeInViewport();
  await expect(notes).toContainText('24–26');
  await notes.locator('summary').click();
  await expect(chapter).toBeHidden();
});

test('without scripts every dated fragment clears the navigation and keeps the next record in the prose column', async ({ browser }, info) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: info.project.use.viewport });
  try {
    const page = await context.newPage();
    await page.route('https://fonts.loli.net/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
    for (const [world, id, next, text] of [
      ['arknights', 'evt-631', 'evt-632', '弹巢'],
      ['wh40k', 'wh-075', 'wh-076', '灵能者'],
      ['ff14', 'ff14-168', 'ff14-169', '移动都市'],
    ]) {
      await page.goto(info.project.use.baseURL + '/.ats/' + world + '-chronicle.html#' + id);
      const record = page.locator('#' + id);
      const date = record.locator('time');
      await expect(date).toBeInViewport();
      await expect(record).toContainText(text);
      const nav = await page.locator('#nav').boundingBox();
      expect((await date.boundingBox()).y, id).toBeGreaterThanOrEqual(nav.y + nav.height);
      const currentBox = await record.boundingBox();
      const following = await page.locator('#' + next).boundingBox();
      expect(following.x, id).toBeCloseTo(currentBox.x, 0);
      expect(following.y, id).toBeGreaterThanOrEqual(currentBox.y + currentBox.height - 1);
      const toggle = record.locator('details summary');
      await toggle.click();
      await expect(record.locator('details p').first()).toBeVisible();
    }
  } finally { await context.close(); }
});
