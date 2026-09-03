import { chromium } from 'playwright';

const OUT = '/Users/saint/Desktop/Projects/Saibi/docs/screenshots';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });

const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));

await page.goto('http://localhost:4321/', { waitUntil: 'networkidle' });
await page.waitForTimeout(500);

const shot = async (name) => {
  await page.waitForTimeout(320);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('shot', name);
};
const space = (name) =>
  page.locator('.sidebar__nav .spacerow', { hasText: name }).first().click();

await shot('01-chat');

await space('help-forum');
await shot('02-forum-list');

await page.getByText('Streaming responses stall after roughly forty chunks').click();
await shot('03-thread');

await page.getByRole('button', { name: /Mark what fixed it/ }).click();
const boxes = page.locator('.answer__select input');
await boxes.nth(1).check();
await boxes.nth(2).check();
await page.locator('.thread__split').scrollIntoViewIfNeeded();
await shot('04-split');

// Confirm the split, which awards reputation and unlocks a role threshold.
await page.getByRole('button', { name: /Confirm split across 2/ }).click();
await shot('05-awarded');

// Knowledge base, after promotion is available
await space('knowledge-base');
await shot('06-knowledge');

// Repository space
await space('hermes');
await shot('07-repository');
await page.getByRole('tab', { name: /Issues/ }).click();
await shot('08-issues');

// Events, with a proposal awaiting approval
await space('events');
await shot('09-events');

// Local chapter
await space('london');
await shot('10-chapter');

// Live: open video room, then the closed audio room
await space('Main Stage');
await shot('11-live-open');
await space('Pairing Room');
await shot('12-live-closed');

// Project space
await space('eval-harness');
await shot('13-project');

// Context menu on a message
await space('general');
await page.waitForTimeout(400);
await page.locator('.msg').nth(3).click({ button: 'right' });
await shot('14-context-menu');
await page.keyboard.press('Escape');

// Theme switching: apply Fieldnote (light) from server settings
await page.getByRole('button', { name: 'Server settings' }).first().click();
await page.getByRole('tab', { name: /Themes/ }).click();
await shot('15-themes');
await page.getByRole('button', { name: 'Apply' }).nth(1).click();
await page.waitForTimeout(400);
await shot('16-themes-light');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await shot('16b-light-shell');

// Cosmetic studio in the light theme
await page.getByRole('button', { name: 'Cosmetics and inventory' }).click();
await page.getByRole('tab', { name: 'Studio' }).click();
await shot('17-studio');
await page.keyboard.press('Escape');

// Compact profile card
await page.locator('.memberrow').first().click();
await shot('18-profile-card');
await page.keyboard.press('Escape');

// Narrower desktop width
await page.setViewportSize({ width: 1180, height: 900 });
await page.waitForTimeout(300);
await shot('19-narrow');

await browser.close();
if (errors.length) { console.error('CONSOLE ERRORS:\n' + errors.join('\n')); process.exit(1); }
console.log('no console errors');
