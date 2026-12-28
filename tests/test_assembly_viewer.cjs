/* Run with Node.js and Playwright installed; no private board or fixed paths. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const fixture = process.argv[2];
if (!fixture) throw new Error('Usage: node tests/test_assembly_viewer.cjs /path/to/assembly-demo.html');

async function run(browser, width, deviceScaleFactor) {
  const context = await browser.newContext({ viewport: { width, height: 1000 }, deviceScaleFactor });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const grid = page.locator('#position-grid');
  const cell = i => grid.locator(`[data-position-index="${i}"]`);
  const active = () => grid.locator('.highlighted .position-name').allTextContents();
  try {
    await page.goto(pathToFileURL(path.resolve(fixture)).href);
    await page.waitForFunction(() => initDone);
    assert.equal(await page.locator('#bombody tr').count(), 43);
    assert.equal(await grid.locator('button').count(), 42);
    assert.equal(await grid.evaluate(el => el.parentElement.id), 'bomdiv');
    await page.locator('#bomrow1').hover();
    assert.deepEqual(await active(), ['A1']);
    assert(await page.evaluate(() => {
      const canvas = allcanvas.front.highlight;
      return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some(v => v !== 0);
    }), 'PCB highlight canvas contains rendered pixels');
    if (process.env.IBOM_TEST_SCREENSHOTS) {
      fs.mkdirSync(process.env.IBOM_TEST_SCREENSHOTS, { recursive: true });
      await page.screenshot({ path: path.join(process.env.IBOM_TEST_SCREENSHOTS, `assembly-demo-${width}.png`) });
    }
    await cell(2).hover();
    assert.deepEqual(await active(), ['A3']);
    assert.equal(await page.locator('#bombody tr.highlighted td.position').textContent(), 'A3');
    await page.mouse.move(0, 0);
    assert.deepEqual(await active(), ['A1']);

    const pointer = await page.evaluate(() => {
      const b = pcbdata.footprints[0].bbox;
      const t = allcanvas.front.transform;
      const r = document.getElementById('frontcanvas').getBoundingClientRect();
      return { x: r.x + (b.pos[0] * t.s + t.panx + t.x) * t.zoom / devicePixelRatio,
        y: r.y + (b.pos[1] * t.s + t.pany + t.y) * t.zoom / devicePixelRatio };
    });
    await page.mouse.move(pointer.x, pointer.y);
    await page.waitForFunction(() => footprintHoverState !== null);
    assert.deepEqual(await active(), ['A1']);
    await page.mouse.move(0, 0);

    // Independent checkbox visibility does not erase stored completion state.
    await page.locator('#bombody input[data-bom-checkbox="Sourced"]').first().check();
    await page.evaluate(() => { setShowBomCheckbox('Sourced', false); });
    assert.equal(await page.locator('#bombody input[data-bom-checkbox="Sourced"]').count(), 0);
    await page.reload();
    await page.waitForFunction(() => initDone);
    assert.equal(await page.locator('#bombody input[data-bom-checkbox="Sourced"]').count(), 0);
    await page.evaluate(() => { setShowBomCheckbox('Sourced', true); });
    assert(await page.locator('#bombody input[data-bom-checkbox="Sourced"]').first().isChecked());

    // Preserve upstream's quantity multiplier, including the organizer cells.
    await page.locator('#qty-multiplier').fill('3');
    await page.locator('#position-grid-toggle').click();
    assert(await page.locator('#position-grid-overlay').isVisible());
    assert.equal(await cell(0).locator('.position-value').textContent(), '1k');
    assert.equal(await cell(0).locator('.position-references').textContent(), 'R1, R2');
    assert.equal(await cell(2).locator('.position-references').textContent(), 'R4');
    assert(await cell(0).evaluate(cell => {
      const refs = cell.querySelector('.position-references').getBoundingClientRect();
      const value = cell.querySelector('.position-value').getBoundingClientRect();
      return value.x - refs.right >= 11 && Math.abs(refs.y + refs.height / 2 - value.y - value.height / 2) <= 1;
    }), 'references and value share one row with a gap');
    assert.equal(await cell(0).locator('.position-footprint').textContent(), 'R_0603_1608Metric');
    assert.equal(await cell(0).locator('.position-quantity').textContent(), 'Qty 6');
    await page.locator('#position-grid-overlay-toggle').click();
    assert(await grid.isHidden());
    await page.locator('#position-grid-toggle').click();
    assert(await grid.isVisible());
    await page.locator('#position-grid-toggle').click();
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => settings.positionGridMode), 'small');
    await cell(2).click();
    await page.mouse.move(0, 0);
    assert.deepEqual(await active(), ['A3']);

    await page.locator('#bomscroll').evaluate(el => { el.scrollTop = el.scrollHeight; });
    assert(await page.evaluate(() => bombody.lastElementChild.getBoundingClientRect().bottom <=
      document.getElementById('position-grid').getBoundingClientRect().top - 7));
    await cell(41).hover();
    assert(await page.evaluate(() => document.querySelector('#bombody tr.highlighted').getBoundingClientRect().bottom <=
      document.getElementById('position-grid').getBoundingClientRect().top - 7));
    await page.mouse.move(0, 0);
    await page.evaluate(() => { setPositionGridMode('hidden'); });
    assert.equal(await page.locator('#position-grid-clearance').evaluate(el => el.offsetHeight), 0);
    await page.evaluate(() => { setPositionGridMode('small'); changeBomLayout('top-bottom'); });
    await page.locator('#bomscroll').evaluate(el => { el.scrollTop = el.scrollHeight; });
    assert(await page.evaluate(() => bombody.lastElementChild.getBoundingClientRect().bottom <=
      document.getElementById('position-grid').getBoundingClientRect().top - 7));

    // Palettes preserve semantic PCB highlight colors and current selection.
    await page.evaluate(() => { changeBomLayout('left-right'); });
    for (const dark of [false, true]) {
      await page.evaluate(dark => { setDarkMode(dark); }, dark);
      for (const name of ['green', 'blue', 'orange', 'purple', 'cyan', 'gray']) {
        await page.evaluate(name => { setAccentColor(name); }, name);
        assert.equal(await page.evaluate(() => topmostdiv.dataset.accent), name);
        assert.equal(await page.evaluate(() => getComputedStyle(topmostdiv).getPropertyValue('--pad-color-highlight').trim()), '#D04040');
      }
    }
    await page.evaluate(() => { setAccentColor('blue'); });
    await page.reload();
    await page.waitForFunction(() => initDone);
    assert.equal(await page.locator('#accentColor').inputValue(), 'blue');
    await page.evaluate(() => { changeCanvasLayout('B'); });
    assert(await cell(0).isDisabled());
    assert(await cell(1).isEnabled());
    await cell(1).hover();
    assert.deepEqual(await active(), ['A2']);
    await page.mouse.move(0, 0);
    await page.evaluate(() => { changeCanvasLayout('FB'); updateFilter('43k'); });
    assert(await cell(0).isDisabled());
    await page.evaluate(() => { updateFilter(''); footprintsHovered(pcbdata.bom.both[42].map(ref => ref[1])); });
    assert.deepEqual(await active(), [], 'G1 does not wrap to A1');
    await page.evaluate(() => { clearFootprintHover(); changeBomMode('ungrouped'); });
    assert.equal(await page.locator('#bombody tr').count(), 44);
    await page.evaluate(() => { changeBomMode('grouped'); changeBomLayout('bom-only'); });
    assert(await grid.isHidden());
    await page.evaluate(() => { changeBomLayout('left-right'); pcbdata.nets = ['GND']; changeBomMode('netlist'); });
    assert(await grid.isHidden());
    assert.deepEqual(errors, []);
    console.log(`PASS assembly organizer viewer (${width}px, DPR ${deviceScaleFactor})`);
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.IBOM_BROWSER_CHANNEL || undefined, headless: true });
  try {
    await run(browser, 1440, 1);
    await run(browser, 390, 2);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
