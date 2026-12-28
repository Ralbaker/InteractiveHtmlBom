const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const fixture = process.argv[2];
if (!fixture) throw new Error('Usage: node tests/test_tray_sorting.cjs /path/to/assembly-demo.html');

async function run(browser, width) {
  const context = await browser.newContext({ viewport: { width, height: 1000 } });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const grid = page.locator('#position-grid');
  const cell = index => grid.locator(`[data-position-index="${index}"]`);
  const overlay = page.locator('#position-grid-overlay');
  try {
    await page.goto(pathToFileURL(path.resolve(fixture)).href);
    await page.waitForFunction(() => initDone);
    await page.locator('#position-grid-toggle').click();
    assert(await overlay.isVisible());
    assert.equal(await grid.locator('.tray-sorted').count(), 0, 'all groups start unsorted');
    assert.equal(await cell(5).locator('.position-value').textContent(), 'TestPoint');
    assert.equal(await cell(5).locator('.position-footprint').textContent(), '');
    assert(await cell(5).isEnabled(), 'missing package does not disable sorting');
    assert.equal(await cell(5).evaluate(el => getComputedStyle(el).opacity), '1');
    await cell(0).click();
    assert(await overlay.isVisible());
    assert.equal(await cell(0).getAttribute('aria-pressed'), 'true');
    assert.equal(await cell(0).evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(65, 70, 77)');
    assert.equal(await page.evaluate(() => getStoredCheckboxRefs('Sourced').size), 0);
    assert.equal(await page.evaluate(() => getStoredCheckboxRefs('Placed').size), 0);
    await page.mouse.move(10, 10);
    assert.equal(await cell(0).evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(65, 70, 77)');
    await cell(0).click();
    assert.equal(await cell(0).getAttribute('aria-pressed'), 'false');
    await page.mouse.move(10, 10);
    assert.notEqual(await cell(0).evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(65, 70, 77)');
    await cell(0).click();
    await cell(5).click();
    await cell(2).focus();
    await page.keyboard.press('Space');
    assert.equal(await cell(2).getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('Enter');
    assert.equal(await cell(2).getAttribute('aria-pressed'), 'false');
    const saved = await page.evaluate(() => JSON.parse(JSON.stringify(settings)));
    assert.equal(saved.sortedTrayGroups.length, 2);
    await page.reload();
    await page.waitForFunction(() => initDone);
    assert(await overlay.isVisible());
    assert.equal(await grid.locator('.tray-sorted').count(), 2, 'sort state survives reload');

    for (const dark of [false, true]) {
      await page.evaluate(dark => { setDarkMode(dark); }, dark);
      for (const name of ['green', 'blue', 'orange', 'purple', 'cyan', 'gray']) {
        await page.evaluate(name => { setAccentColor(name); }, name);
        await cell(0).hover();
        assert.equal(await cell(0).evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(65, 70, 77)');
        assert.equal(await cell(0).evaluate(el => getComputedStyle(el).color), 'rgb(245, 246, 247)');
      }
    }
    await page.mouse.move(10, 10);
    await page.evaluate(() => { updateFilter('43k'); });
    assert(await cell(5).isEnabled(), 'filtered-out populated groups can still be sorted in large view');
    assert.equal(await cell(5).evaluate(el => getComputedStyle(el).opacity), '1');
    await cell(5).click();
    assert.equal(await cell(5).getAttribute('aria-pressed'), 'false');
    await cell(5).click();
    assert.equal(await cell(5).getAttribute('aria-pressed'), 'true');
    await page.evaluate(() => { updateFilter(''); changeCanvasLayout('F'); });
    assert(await cell(1).isEnabled(), 'back-side groups also remain markable in large view');
    await cell(1).click();
    assert.equal(await cell(1).getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('Escape');
    assert(await cell(1).isDisabled(), 'small-view selection still respects board-side filtering');
    const before = await page.evaluate(() => settings.sortedTrayGroups.length);
    await cell(0).click();
    assert.equal(await page.evaluate(() => settings.sortedTrayGroups.length), before, 'small clicks do not toggle sorting');

    // Marks follow exact group identity, not a row number or a tray cell position.
    await page.evaluate(() => {
      clearFootprintHover();
      bomSortFunction = null;
      currentSortColumn = null;
      currentSortOrder = null;
      const groups = pcbdata.bom.both;
      [groups[0], groups[2]] = [groups[2], groups[0]];
      populateBomTable();
      setPositionGridMode('large');
    });
    assert.equal(await cell(0).getAttribute('aria-pressed'), 'false');
    assert.equal(await cell(2).getAttribute('aria-pressed'), 'true');
    await page.evaluate(() => {
      const ref = pcbdata.bom.both[2][0][1];
      pcbdata.bom.fields[ref][config.fields.indexOf('Value')] = 'changed';
      updatePositionGrid();
    });
    assert.equal(await cell(2).getAttribute('aria-pressed'), 'false', 'changed components do not inherit stale marks');
    await page.evaluate(saved => { overwriteSettings(saved); }, saved);
    assert.equal(await cell(5).getAttribute('aria-pressed'), 'true', 'settings import restores valid marks');
    assert.equal(await cell(2).getAttribute('aria-pressed'), 'false', 'settings import rejects changed group identities');
    if (process.env.IBOM_TEST_SCREENSHOTS) {
      fs.mkdirSync(process.env.IBOM_TEST_SCREENSHOTS, { recursive: true });
      await page.screenshot({ path: path.join(process.env.IBOM_TEST_SCREENSHOTS, `tray-sorting-${width}.png`) });
    }
    await page.evaluate(() => {
      const old = JSON.parse(JSON.stringify(settings));
      delete old.sortedTrayGroups;
      overwriteSettings(old);
    });
    assert.equal(await grid.locator('.tray-sorted').count(), 0, 'old settings have no automatic marks');
    await page.evaluate(() => {
      writeStorage('sortedTrayGroups', '{invalid');
    });
    await page.reload();
    await page.waitForFunction(() => initDone);
    assert.equal(await grid.locator('.tray-sorted').count(), 0, 'malformed storage resets only sorting progress');
    assert.deepEqual(errors, []);
    console.log(`PASS tray sorting toggle, persistence/import, stable group identity, unpackaged/filtered/other-side parts, keyboard and six accents (${width}px)`);
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.IBOM_BROWSER_CHANNEL || undefined, headless: true });
  try {
    await run(browser, 1440);
    await run(browser, 390);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
