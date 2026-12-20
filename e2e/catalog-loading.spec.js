const { test, expect } = require('@playwright/test');

// Keep the module off the page until the native activation has opened the
// requested section. This exercises real links, including clicks from an
// already shared URL, without making the test depend on network speed.
const catalogs = [
  ['wh40k-war-zones', 'zone', 'pariah-nexus', 'armageddon', '.wh-zone-point[data-zone-target]', '#armageddon-details'],
  ['wh40k-factions', 'faction', 'imperium', 'chaos', '[data-faction-toggle]', '#chaos-detail'],
  ['ff14-reflections', 'reflection', 'source', 'reflection-9', '[data-reflection-id]', '#reflection-9'],
  ['ff14-journeys', 'journey', 'legacy', 'shadowbringers', '[data-journey-id]', '#shadowbringers'],
];

for (const [catalog, parameter, original, selected, controls, detail] of catalogs) {
  test(catalog + ' opens an early choice and keeps it when the module arrives', async ({ page }) => {
    const world = catalog.split('-')[0];
    const modulePath = '**/js/chunks/' + world + '-entry-*.js';
    let resume;
    const held = new Promise(resolve => { resume = resolve; });
    await page.route(modulePath, async route => {
      await held;
      await route.continue();
    });
    const start = '/.ats/' + catalog + '.html?' + parameter + '=' + original + '#' + original;
    const link = page.locator(controls + '[href="#' + selected + '"]');
    const view = page.locator(detail);
    const nav = await page.goto(start);
    expect(nav.ok()).toBe(true);
    const history = await page.evaluate(() => window.history.length);
    try {
      await expect(page.locator('main .is-interactive')).toHaveCount(0);
      await link.click();
      await expect(view).toBeVisible();
      await expect(view).toBeInViewport();
      expect(new URL(page.url()).hash).toBe('#' + selected);
    } finally {
      resume();
    }
    const state = parameter === 'faction' ? 'aria-expanded' : 'aria-pressed';
    await expect(link).toHaveAttribute(state, 'true');
    await expect(view).toBeVisible();
    await expect(view).toBeInViewport();
    expect(new URL(page.url()).searchParams.get(parameter)).toBe(selected);
    expect(await page.evaluate(() => window.history.length)).toBe(history + 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize().width);

    const prior = page.locator(controls + '[href="#' + original + '"]');
    await prior.press('Space');
    await expect(prior).toHaveAttribute(state, 'true');
    expect(new URL(page.url()).hash).toBe('#' + original);
    if (world === 'ff14') {
      await page.goBack();
      await expect(link).toHaveAttribute(state, 'true');
      await expect(view).toBeVisible();
    }
  });
}
