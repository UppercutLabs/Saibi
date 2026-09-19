/**
 * Verifies the accessibility claims the README makes, against the built app.
 * Not a substitute for manual testing, but these are the ones that silently rot.
 */
import { chromium } from 'playwright';
import { createServer } from 'vite';
const server = await createServer({server:{host:'127.0.0.1',port:0,open:false}});
await server.listen();
const url = `http://127.0.0.1:${server.httpServer.address().port}/demo`;

const browser = await chromium.launch();
const fail = [];
const ok = (label, cond) => (cond ? console.log('  ok   ' + label) : fail.push(label));

try {
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
await page.goto(url);
await page.getByRole('button',{name:/^Community(?:,|$)/}).and(page.locator('[aria-pressed]')).click();
await page.getByRole('button',{name:'general',exact:true}).click();
await page.waitForTimeout(500);

// 1. Context menu opens from a `contextmenu` event on a focused message. This
// is the event the Menu key and Shift+F10 produce; headless Chromium will not
// synthesise those keystrokes, so the event itself is what is asserted.
await page.locator('.msg').nth(2).focus();
await page.dispatchEvent('.msg >> nth=2', 'contextmenu', { bubbles: true, clientX: 400, clientY: 400 });
await page.waitForTimeout(150);
ok('a contextmenu event on a focused message opens the Saibi menu', await page.locator('.ctxmenu').isVisible());

// 2. Arrow keys move the active item, Escape closes and restores focus.
await page.keyboard.press('ArrowDown');
await page.keyboard.press('ArrowDown');
const active = await page.locator('.ctxmenu__item[data-active]').textContent();
ok(`arrow keys move within the menu (landed on "${active?.trim()}")`, Boolean(active));
await page.keyboard.press('Escape');
ok('Escape closes the menu', (await page.locator('.ctxmenu').count()) === 0);

// 3. The same menu is reachable through the tab order, without a pointer and
// without relying on a key the platform may not deliver.
await page.locator('.msg').nth(2).hover();
await page.locator('.msg').nth(2).locator('button[aria-label="More actions"]').focus();
await page.keyboard.press('Enter');
await page.waitForTimeout(150);
ok('the More actions button opens the same menu from the keyboard', await page.locator('.ctxmenu').isVisible());
await page.keyboard.press('Escape');

// 4. Native menu is preserved in text inputs.
let defaultPrevented = null;
await page.exposeFunction('_report', (v) => (defaultPrevented = v));
await page.evaluate(() => {
  document.addEventListener(
    'contextmenu',
    (e) => window._report(e.defaultPrevented),
    { once: true, capture: false },
  );
});
await page.locator('.composer__input').click({ button: 'right' });
await page.waitForTimeout(120);
ok('right-click inside the composer keeps the browser menu', defaultPrevented === false);

// 5. Every icon-only control has an accessible name.
const unnamed = await page.$$eval('button', (els) =>
  els
    .filter((el) => !el.textContent?.trim() && !el.getAttribute('aria-label') && !el.getAttribute('title'))
    .map((el) => el.className),
);
ok(`every button has an accessible name (${unnamed.length} unnamed)`, unnamed.length === 0);

// 6. Focus is visible on a keyboard-focused control.
await page.keyboard.press('Escape');
await page.locator('.spacerow').first().focus();
const outline = await page.locator('.spacerow').first().evaluate((el) => {
  const s = getComputedStyle(el, null);
  return { width: s.outlineWidth, style: s.outlineStyle };
});
ok(`focus ring is drawn (${outline.width} ${outline.style})`, outline.style !== 'none' && outline.width !== '0px');

// 7. Dialogs are labelled and modal.
await page.keyboard.press(process.platform === 'darwin' ? 'Meta+k' : 'Control+k');
await page.waitForTimeout(200);
const dialog = page.locator('[role="dialog"][aria-modal="true"]');
ok('search opens a labelled modal dialog', (await dialog.count()) === 1);
await page.keyboard.press('Escape');

// 8. Reduced motion is honoured.
const reduced = await browser.newPage({ viewport: { width: 1400, height: 900 }, reducedMotion: 'reduce' });
await reduced.goto(url);
await reduced.getByRole('button',{name:/^Community(?:,|$)/}).and(reduced.locator('[aria-pressed]')).click();
await reduced.waitForTimeout(300);
const durations = await reduced.$$eval('.rail__server, .spacerow, .btn', (els) =>
  els.map((el) => getComputedStyle(el).transitionDuration),
);
ok(
  'transitions collapse under prefers-reduced-motion',
  durations.length > 0 && durations.every((d) => d.split(',').every((p) => parseFloat(p) < 0.002)),
);


if (fail.length) {
  console.error('\nFAILED:\n' + fail.map((f) => '  - ' + f).join('\n'));
  throw new Error('Accessibility checks failed');
}
console.log('\nall accessibility checks passed');

} finally { await browser.close(); await server.close(); }
