const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.route('https://fonts.loli.net/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
});

test('Terra map searches the selected place and the same query survives a return from the reader', async ({ page }) => {
  await page.goto('/.ats/arknights.html');
  const launcher = page.locator('[data-atlas-launch]');
  await launcher.click();
  await expect(page.getByRole('dialog', { name: /泰拉诸国行政概略图/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(launcher).toBeFocused();
  const pin = page.locator('.terra-survey').getByRole('link', { name: /维多利亚/ });
  await pin.focus();
  const count = await pin.getAttribute('data-pin-count');
  await expect(page.locator('.terra-brief footer')).toContainText(count + ' 条记录');
  await pin.click();
  const field = page.locator('#ark-lookup');
  await expect(field).toHaveValue('维多利亚');
  await expect(page.locator('.ark-count')).toContainText('匹配 ' + count + ' 条记录');
  await expect(page.locator('.ark-count')).toBeInViewport();
  const results = page.locator('.ark-record-matches a');
  const first = results.first();
  await expect(first).toBeVisible();
  const destination = await first.getAttribute('href');
  await first.click();
  await expect(page.locator(destination)).toBeFocused();
  await page.locator('[data-ark-reader-close]').click();
  await expect(first).toBeFocused();
  await expect(first).toBeInViewport();
  await expect(field).toHaveValue('维多利亚');
  await expect(page.locator('#ark-reader')).toBeHidden();
  await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe('维多利亚');
});

test('Terra histogram, title search, IME and major-only filter use one directory', async ({ page }) => {
  await page.goto('/.ats/arknights-chronicle.html');
  const bar = page.locator('[data-ark-era="6"]');
  const chapters = page.locator('#ark-chapter-list > :visible');
  await expect(bar).toBeVisible();
  const labelSize = await page.locator('.ark-histogram button b').evaluateAll(labels => {
    const chart = document.querySelector('.tl-cover-telemetry').getBoundingClientRect();
    const port = document.querySelector('.ark-histogram');
    return labels.every(label => {
      const rect = label.getBoundingClientRect();
      return rect.left >= chart.left && rect.right <= chart.right + port.scrollWidth - port.clientWidth &&
        rect.bottom <= chart.bottom && parseFloat(getComputedStyle(label).fontSize) >= 12;
    });
  });
  expect(labelSize).toBe(true);
  const all = await chapters.count();
  await bar.click();
  await expect(page.locator('.ark-era-select')).toHaveValue('6');
  await expect(bar).toHaveAttribute('aria-pressed', 'true');
  expect(await chapters.count()).toBeLessThan(all);
  expect(await chapters.count()).toBeGreaterThan(0);
  await page.locator('.ark-major-only input').check();
  await expect(page).toHaveURL(/era=6&major=1/);
  await page.reload();
  await expect(bar).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.ark-major-only input')).toBeChecked();
  await page.locator('.ark-clear').click();
  const field = page.locator('#ark-lookup');
  await expect(field).toBeFocused();
  await expect(chapters).toHaveCount(all);
  await field.evaluate(input => {
    input.value = 'no-match-404';
    input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
  });
  await expect(chapters).toHaveCount(all);
  await field.dispatchEvent('compositionend');
  await expect(page.locator('.ark-count')).toContainText('未找到');
  await field.fill('evt-');
  await expect(page.locator('.ark-record-matches a')).toHaveCount(32);
  await page.locator('.ark-more-records').click();
  await expect(page.locator('.ark-record-matches a').nth(32)).toBeFocused();
  await field.fill('ｅｖｔ－４８０');
  await field.press('Enter');
  await expect(page.locator('.ark-record-matches a[href="#evt-480"]')).toBeFocused();
});

test('Terra date track previews without navigation, then reveals a concurrent record', async ({ page }) => {
  await page.goto('/.ats/arknights-chronicle.html#evt-480');
  await expect(page.locator('#evt-480')).toBeFocused();
  const slider = page.getByRole('slider', { name: '本章记录定位' });
  const index = await slider.inputValue();
  const id = await page.locator('#evt-480').evaluate(record => {
    const entries = [...record.closest('.ark-reader-chapter').querySelectorAll('.ark-reader-record')];
    return entries[entries.indexOf(record) + 1].id;
  });
  await slider.evaluate(input => {
    input.stepUp();
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(slider).toHaveAttribute('aria-valuetext', new RegExp('^' + (Number(index) + 2) + ' /'));
  await expect(page).toHaveURL(/#evt-480$/);
  await slider.dispatchEvent('change');
  await expect(page.locator('details[open] #' + id)).toBeInViewport();
  await expect(page.locator('#' + id)).toHaveClass(/is-current/);
  expect(new URL(page.url()).hash).toBe('#' + id);
  await page.locator('.ark-event-track').getByRole('button', { name: '上一条记录' }).click();
  await expect(page).toHaveURL(/#evt-480$/);
  await expect(slider).toHaveValue(index);
});

test('story waypoints stay inside an explicitly opened dossier', async ({ page }) => {
  await page.goto('/.ats/arknights-stories.html#nearl');
  const file = page.locator('#nearl');
  const gate = file.locator('.story-spoiler > summary');
  const stop = file.locator('.story-waypoints button').nth(2);
  await expect(stop).toBeHidden();
  await gate.click();
  await expect(stop).toBeVisible();
  await stop.press('Enter');
  const step = page.locator('#' + await stop.getAttribute('aria-controls'));
  await expect(step).toBeFocused();
  await expect(step).toBeInViewport();
  await expect(stop).toHaveAttribute('aria-current', 'location');
  await expect(page.locator('.story-spoiler[open]')).toHaveCount(1);
  await gate.click();
  await expect(stop).toBeHidden();
});

test('Integrated Strategies preserves the selected print and switches to an all-topic list', async ({ page }) => {
  await page.goto('/.ats/arknights-integrated-strategies.html');
  const cards = page.locator('.is-index-card:visible');
  await expect(cards).toHaveCount(1);
  await page.locator('[data-channel="phantom"]').click();
  await page.locator('[data-channel="phantom"]').press('ArrowRight');
  await expect(cards).toHaveAttribute('data-theme', 'mizuki');
  await expect.poll(() => cards.locator('img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  await page.locator('[data-view-mode=list]').click();
  await expect(cards).toHaveCount(7);
  await page.reload();
  await expect(page.locator('[data-view-mode=list]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-view-mode=exhibit]').click();
  await expect(cards).toHaveAttribute('data-theme', 'mizuki');
});

test('a run tracks required steps only and can be resumed, cleared and undone', async ({ page }) => {
  await page.goto('/.ats/arknights-is-mizuki.html');
  const choices = page.locator('.is-itinerary button');
  await expect(choices.first()).toBeHidden();
  await page.locator('[data-spoiler-accept]').click();
  await choices.last().click();
  const route = page.locator('.is-route-guide').last();
  await expect(route).toHaveAttribute('open');
  await expect(route.locator('summary')).toBeFocused();
  const checks = route.getByRole('checkbox');
  const steps = route.locator('.is-route-sequence .is-route-step');
  const length = await steps.count();
  expect(length).toBeGreaterThan(1);
  await expect(checks).toHaveCount(length);
  await expect(page.locator('.is-route-optional input')).toHaveCount(0);
  await checks.first().check();
  await route.getByText('下个未完成').click();
  await expect(steps.nth(1)).toBeFocused();
  await expect(steps.nth(1)).toBeInViewport();
  await page.reload();
  await choices.last().click();
  await expect(checks.first()).toBeChecked();
  await expect(page.locator('.is-route-guide').first().locator('input:checked')).toHaveCount(0);
  await route.getByRole('button', { name: '清空', exact: true }).click();
  await expect(checks.first()).not.toBeChecked();
  await route.getByRole('button', { name: '撤销清空' }).click();
  await expect(checks.first()).toBeChecked();
  for (let i = 1; i < length; i++) await checks.nth(i).check();
  await route.getByRole('button', { name: '终局判定' }).click();
  await expect(route.locator('.is-route-state-grid, .is-route-final').first()).toBeFocused();
});

test('Phantom branches fit the smallest field guide without clipping names', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/.ats/arknights-is-phantom.html');
  await page.locator('[data-spoiler-accept]').click();
  const nodes = page.locator('.is-topology-node');
  await expect(nodes).toHaveCount(4);
  for (const node of await nodes.all()) {
    expect(await node.evaluate(el => {
      const a = el.getBoundingClientRect();
      const label = el.querySelector('strong');
      const b = label.getBoundingClientRect();
      return a.width > 120 && b.left >= a.left && b.right <= a.right && label.scrollWidth <= label.clientWidth + 1;
    })).toBe(true);
  }
});

test('a Warhammer transmission opens the corresponding sector and its linked factions', async ({ page }) => {
  await page.goto('/.ats/wh40k.html');
  const firstSignal = page.locator('[data-signal]').first();
  await firstSignal.focus();
  await firstSignal.press('ArrowLeft');
  await expect(page.locator('[data-signal="pariah-nexus"]')).toBeFocused();
  await expect(page.locator('[data-report]:visible')).toHaveCount(1);
  await page.locator('[data-report="pariah-nexus"]').click();
  const point = page.locator('.wh-zone-point[data-zone-target=pariah-nexus]');
  const source = page.locator('#pariah-nexus-details');
  await expect(source).toBeVisible();
  await expect(point).toHaveAttribute('aria-pressed', 'true');
  await source.locator('.wh-return-map').click();
  await expect(point).toBeFocused();
  await point.press('ArrowRight');
  const first = page.locator('.wh-zone-point').first();
  await expect(first).toBeFocused();
  await expect(page.locator('.wh-map-status')).toContainText('阿米吉多顿');
  await first.press('Enter');
  await expect(page.locator('#armageddon .wh-zone-trigger')).toBeFocused();
  await expect(page).toHaveURL(/zone=armageddon#armageddon$/);
  await expect(source).toBeHidden();
  await page.locator('#armageddon .wh-affiliates a[href*="faction=orks"]').click();
  await expect(page.locator('#orks .wh-faction-detail')).toBeVisible();
  await expect(page.locator('#orks [data-record=wh-115]')).toBeVisible();
});

test('Warhammer comparisons use shared record IDs and distinguish an empty intersection', async ({ page }) => {
  await page.goto('/.ats/wh40k-factions.html');
  const sides = page.locator('[data-compare-side]');
  const records = page.locator('.wh-common-records');
  await sides.last().selectOption('necrons');
  await expect(sides.first().locator('option[value="necrons"]')).toBeDisabled();
  await expect(records.locator('a')).toHaveCount(8);
  for (const id of ['wh-171', 'wh-174', 'wh-175', 'wh-180', 'wh-182', 'wh-205', 'wh-117', 'wh-120']) {
    await expect(records.locator(`a[href$="#${id}"]`)).toBeVisible();
  }
  const picker = page.locator('.wh-concordance .wh-chapter-select');
  await picker.selectOption('从第 101 圣所到达姆诺斯');
  await expect(records.locator('a')).toHaveCount(3);
  await expect(records.locator('a[href$="#wh-174"]')).toBeVisible();
  await sides.first().selectOption('chaos');
  await expect(records.locator('a[href$="#wh-164"]')).toBeVisible();
  await sides.last().selectOption('leagues-of-votann');
  await expect(records.locator('a')).toHaveCount(0);
  await expect(records).toContainText('未收录');
  await page.locator('[data-faction-filter="warp"]').click();
  await expect(page.locator('[data-faction-id]:visible')).toHaveCount(1);
  await page.locator('[data-faction-toggle="chaos"]').click();
  await expect(page).toHaveURL(/faction=chaos#chaos$/);
  await page.locator('[data-faction-filter="xenos"]').click();
  const filtered = new URL(page.url());
  expect(filtered.pathname).toBe('/.ats/wh40k-factions.html');
  expect(filtered.hash).toBe('');
  expect(filtered.searchParams.has('faction')).toBe(false);
  expect(filtered.searchParams.get('compare')).toBe('chaos,leagues-of-votann');
  await expect(page.locator('#chaos')).toBeHidden();
});

test('Warhammer eras and the disputed record index open real chapters and dispatches', async ({ page, isMobile }) => {
  await page.goto('/.ats/wh40k-chronicle.html');
  if (isMobile) await page.locator('.wh-era-select').selectOption('great-crusade');
  else await page.locator('[data-era="great-crusade"]').click();
  await expect(page.locator('.wh-era-dossier:visible')).toHaveCount(1);
  await expect(page.locator('#era-great-crusade')).toBeVisible();
  await page.locator('.wh-objections summary').click();
  const record = page.locator('.wh-questioned-record').first();
  const title = await record.textContent();
  await record.click();
  await expect(page.locator('.wh-reader-event[aria-current]')).toContainText(title);
});

test('a dispatch links back to its source sector and can reveal folded contemporaries', async ({ page }) => {
  await page.goto('/.ats/wh40k-chronicle.html#wh-119');
  await expect(page.locator('#reader-wh-119')).toBeFocused();
  const links = page.locator('.wh-field-links a');
  await expect(links.filter({ hasText: '战区' })).toHaveAttribute('href', /zone=fourth-tyrannic-war#fourth-tyrannic-war$/);
  expect(await links.filter({ hasText: '势力' }).evaluateAll(items => items.map(item => item.hash).sort()))
    .toEqual(['#imperium', '#tyranids']);
  await page.goto('/.ats/wh40k-chronicle.html#wh-017');
  await expect(page.locator('#reader-wh-017')).toBeFocused();
  await expect(page.locator('#reader-wh-018')).toBeHidden();
  await page.locator('.wh-dispatch').selectOption({ index: 1 });
  const active = page.locator('details[open] #reader-wh-018');
  await expect(active).toBeFocused();
  await expect(active).toHaveAttribute('aria-current', 'location');
  await expect(active).toBeInViewport();
  expect(new URL(page.url()).hash).toBe('#wh-018');
});

test('the crystal draws every journey once and opens the chosen page', async ({ page }) => {
  await page.goto('/.ats/ff14.html');
  const crystal = page.locator('.ff-echo-crystal');
  const answer = page.locator('.ff-echo-answer a:visible');
  const found = new Set();
  let previous = await answer.getAttribute('href');
  for (let i = 0; i < 9; i++) {
    await crystal.click();
    const href = await answer.getAttribute('href');
    expect(href).not.toBe(previous);
    if (i < 8) found.add(href);
    previous = href;
  }
  expect(found.size).toBe(8);
  const selected = previous.split('#')[1];
  await answer.click();
  await expect(page.locator('[data-journey-panel="' + selected + '"]')).toBeVisible();
  await expect(page.locator('#' + selected + ' h2')).toBeInViewport();
});

test('all fourteen bearings fit, and the next documented world skips empty records', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/.ats/ff14-reflections.html');
  const nodes = page.locator('.ff-reflection-node');
  await expect(nodes).toHaveCount(14);
  for (const node of await nodes.all()) {
    await node.click();
    await expect(node).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.ff-reflection-panel:visible')).toHaveAttribute('id', await node.getAttribute('aria-controls'));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  const advance = page.locator('.ff-known button');
  await expect(page.locator('.ff-reflection-panel .ff-inference')).toHaveCount(7);
  await expect(page.locator('.ff-reflection-panel .ff-quiet-record')).toHaveCount(2);
  for (const id of ['source', ...[1, 2, 3, 4, 5, 6, 7, 9, 10, 12, 13].map(n => 'reflection-' + n)]) {
    await advance.click();
    await expect(page.locator('.ff-reflection-panel:visible')).toHaveAttribute('id', id);
  }
});

test('dragging through several bearings commits only the release destination', async ({ page }) => {
  await page.goto('/.ats/ff14-reflections.html');
  const map = page.locator('.ff-prism-map');
  await expect(page.locator('.ff-known')).toBeVisible();
  await map.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => history.length);
  const dial = await map.boundingBox();
  const x = dial.x + dial.width / 2;
  const y = dial.y + dial.height / 2;
  await page.mouse.move(x, y - dial.height * .25);
  await page.mouse.down();
  await page.mouse.move(x + dial.width * .25, y, { steps: 4 });
  await expect(map).toHaveClass(/is-turning/);
  await expect(page.locator('.ff-reflection-panel:visible')).toHaveAttribute('id', 'source');
  await page.mouse.up();
  await expect(page.locator('.ff-reflection-panel:visible')).toHaveAttribute('id', 'reflection-4');
  expect(await page.evaluate(() => history.length)).toBe(before + 1);
  await page.goBack();
  await expect(page.locator('.ff-reflection-panel:visible')).toHaveAttribute('id', 'source');
});

test('the journey can be turned in order and the mobile sky remains reachable', async ({ page, isMobile }) => {
  await page.goto('/.ats/ff14-journeys.html');
  const prev = page.locator('[data-voyage-step="-1"]');
  await expect(prev).toBeDisabled();
  await page.locator('[data-voyage-step="1"]').click();
  const heading = page.locator('#reborn h2');
  await expect(heading).toBeInViewport();
  await expect(page).toHaveURL(/journey=reborn#reborn$/);
  if (isMobile) {
    const { y, height } = await heading.boundingBox();
    const cdp = await page.context().newCDPSession(page);
    const send = (type, x) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: x ? [{ x, y: Math.round(y + height / 2) }] : [],
    });
    await send('touchStart', 280);
    await send('touchMove', 210);
    await send('touchMove', 130);
    await send('touchEnd');
    await expect(page).toHaveURL(/journey=heavensward#heavensward$/);
    await expect(page.locator('#heavensward h2')).toBeFocused();
    // Immediately swipe back at the same height, before a smooth scroll could settle.
    await send('touchStart', 130);
    await send('touchMove', 210);
    await send('touchMove', 280);
    await send('touchEnd');
    await expect(page).toHaveURL(/journey=reborn#reborn$/);
    await expect(heading).toBeFocused();
    // A right swipe belongs to the reader. Back should still find the page we just left.
    await page.goBack();
    await expect(page).toHaveURL(/journey=heavensward#heavensward$/);
    await expect(page.locator('#heavensward h2')).toBeInViewport();
    await page.goForward();
    await expect(page).toHaveURL(/journey=reborn#reborn$/);
    await expect(heading).toBeInViewport();
    await page.locator('[data-voyage-step="1"]').click();
    await expect(page).toHaveURL(/journey=heavensward#heavensward$/);
    await prev.click();
    await page.locator('.ff-back-to-picker').click();
    await expect(page.locator('[data-journey-id=reborn]')).toBeFocused();
  }
  await page.locator('[data-journey-id=dawntrail]').click();
  await expect(page.locator('[data-voyage-step="1"]')).toBeDisabled();
});

test('quiet reading retains a mid-paragraph position; notes and settings each close first', async ({ page, isMobile }) => {
  await page.goto('/.ats/ff14-chronicle.html#ff14-323');
  const record = page.locator('#ff14-323');
  await expect(record).toBeFocused();
  const focus = page.locator('.ff-focus-toggle');
  const cursor = () => page.evaluate(() => {
    const y = document.querySelector('.ff-reader-bar').getBoundingClientRect().bottom + 26;
    const point = document.caretPositionFromPoint(innerWidth / 2, y);
    const prose = document.querySelector('#ff14-323 .ff-reader-prose');
    if (!point || !prose?.contains(point.offsetNode)) return -1;
    // A caret offset restarts at zero in every paragraph. Measure from the
    // start of the full article so a jump to another paragraph also fails.
    const read = document.createRange();
    read.selectNodeContents(prose);
    read.setEnd(point.offsetNode, point.offset);
    return read.toString().length;
  });
  // Wait for the reader's second layout pass before starting a fresh scroll.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.evaluate(() => window.scrollBy({ top: 360, behavior: 'instant' }));
  await expect.poll(cursor).toBeGreaterThan(40);
  const before = await cursor();
  // Use a viewport click. Scrolling the sticky control into view from CDP
  // would itself scroll the text before the pointer goes down.
  const bar = await focus.boundingBox();
  const x = bar.x + bar.width / 2;
  const y = bar.y + bar.height / 2;
  if (isMobile) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await expect(focus).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.ff-reader-directory')).toBeHidden();
  await expect.poll(async () => Math.abs((await cursor()) - before)).toBeLessThan(24);
  await page.keyboard.press('Escape');
  await expect(focus).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => Math.abs((await cursor()) - before)).toBeLessThan(24);
  await expect(page).toHaveURL(/#ff14-323$/);

  await record.scrollIntoViewIfNeeded();
  await focus.click();
  const tools = page.locator('.ff-reader-tools details');
  await tools.locator('summary').click();
  await page.keyboard.press('Escape');
  await expect(tools).not.toHaveAttribute('open');
  await expect(focus).toHaveAttribute('aria-pressed', 'true');
  const notes = record.locator('.ff-notes-toggle');
  await notes.click();
  const dialog = page.locator('dialog.ff-notes');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('h2')).toHaveText(await record.locator('h3').textContent());
  await expect(dialog.locator('h3').last()).toHaveText('来源');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(notes).toBeFocused();
  await expect(focus).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(focus).toHaveAttribute('aria-pressed', 'false');
});

test('quiet reading keeps a cross-world return path and direct access to chapters', async ({ page }) => {
  await page.goto('/.ats/ff14-chronicle.html#ff14-001');
  await expect(page.locator('#ff14-001')).toBeFocused();
  await page.locator('.ff-focus-toggle').click();
  const link = page.locator('#ff14-001 [data-reader-target]').first();
  const target = await link.getAttribute('data-reader-target');
  await link.click();
  await expect(page.locator('#' + target)).toBeFocused();
  await page.locator('.ff-reader-return button').click();
  await expect(page.locator('#ff14-001')).toBeFocused();
  await expect(page.locator('.ff-focus-toggle')).toHaveAttribute('aria-pressed', 'true');
  const jump = page.locator('.ff-reader-jump');
  const destination = await jump.locator('option').nth(1).getAttribute('value');
  await jump.selectOption({ index: 1 });
  await expect(page.locator('#' + destination)).toBeFocused();
});
