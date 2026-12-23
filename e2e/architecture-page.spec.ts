// First, and on its own line, for the same reason `tenant-fixtures` says so.
import './local-database-url';
import { expect, test, type Page } from '@playwright/test';
import { architecture } from '../src/lib/architecture';
import { ensurePeople, signInAsAdministrator } from './tenant-fixtures';

/**
 * The architecture page, where only a browser can judge it.
 *
 * The layout test proves the geometry on paper: no node on a node, no label on
 * a label. It estimates how wide text is, and it knows nothing of a window, a
 * scroll position, a focus ring or a clock. Those are what this file is about.
 *
 * It runs on the tenant server because it needs a platform administrator.
 */

const URL = '/admin/architecture/';
const DESKTOP = { width: 1440, height: 900 };

/** Console errors and foreign requests, collected for the whole visit. */
function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('request', (request) => {
    const url = new globalThis.URL(request.url());
    const own =
      url.host === '127.0.0.1:3101' &&
      (url.pathname.startsWith('/_next/') ||
        url.pathname === URL ||
        url.pathname.startsWith('/icon') ||
        // The application shell keeps any signed-in session alive.
        url.pathname.startsWith('/api/auth/session/renew'));
    if (!own) problems.push(`request to ${url.host}${url.pathname}`);
  });
  return problems;
}

const step = (page: Page) => page.locator('.arch-timeline [aria-current="step"]');
const panel = (page: Page) => page.locator('.arch-details');
const node = (page: Page, id: string) => page.locator(`[data-node="${id}"]`);

/** Opens an address and waits for the page itself: a loading screen comes first. */
async function open(page: Page, query = '') {
  await page.goto(URL + query);
  await expect(page.locator('.arch-header')).toBeVisible();
}

test.beforeEach(async ({ context, page }) => {
  await ensurePeople();
  await signInAsAdministrator(context);
  await page.setViewportSize(DESKTOP);
});

test('every flow plays by itself to its last step and starts over', async ({ page }) => {
  const problems = watch(page);
  await page.clock.install();
  await open(page);

  for (const flow of architecture.flows) {
    await page.getByRole('button', { name: flow.title }).click();
    for (const [index, { title }] of flow.steps.entries()) {
      await expect(step(page)).toHaveAccessibleName(`Step ${index + 1}: ${title}`);
      await expect(page.locator('.arch-caption h2')).toContainText(title);
      await page.clock.runFor(9_000);
    }
    await expect(step(page)).toHaveAccessibleName(/^Step 1:/u);
  }
  expect(problems).toEqual([]);
});

test('text stays inside its shape, and the whole player fits a laptop window', async ({ page }) => {
  for (const flow of architecture.flows) {
    for (let index = 1; index <= flow.steps.length; index += 1) {
      await open(page, `?flow=${flow.id}&step=${index}`);
      const faults = await page.evaluate(() => {
        const found: string[] = [];
        const outside = (inner: DOMRect, outer: DOMRect) =>
          inner.left < outer.left - 0.5 || inner.right > outer.right + 0.5;
        for (const group of document.querySelectorAll('.arch-pill, .arch-node')) {
          const text = group.querySelector('.arch-node-label, .arch-pill > text')!;
          const shape = group.querySelector('.arch-node-box, .arch-pill > rect')!;
          if (outside(text.getBoundingClientRect(), shape.getBoundingClientRect())) {
            found.push(`"${text.textContent}" leaves its shape`);
          }
        }
        const bar = document.querySelector('.arch-player')!.getBoundingClientRect();
        const lanes = [...document.querySelectorAll('.arch-lane')];
        const lowest = Math.max(...lanes.map((lane) => lane.getBoundingClientRect().bottom));
        if (lowest > bar.top) found.push('the bar covers a layer');
        if (bar.bottom > innerHeight + 0.5) found.push('the bar leaves the window');
        const root = document.documentElement;
        if (root.scrollHeight > innerHeight) found.push('the page scrolls down');
        if (root.scrollWidth > innerWidth) found.push('the page scrolls sideways');
        const caption = document.querySelector('.arch-caption')!;
        if (caption.scrollHeight > bar.height) found.push('the caption is cut');
        return found;
      });
      expect(faults, `${flow.id} step ${index}`).toEqual([]);
    }
  }
});

test('a click opens the details, goes to the visiting step and moves nothing', async ({ page }) => {
  // Short enough that the page itself can scroll, which is when it could jump.
  await page.setViewportSize({ width: 1280, height: 560 });
  await open(page, `?flow=round-to-map&step=1`);
  await page.evaluate(() => scrollTo(0, 60));
  const scroll = () => page.evaluate(() => [scrollX, scrollY]);
  const before = await scroll();
  expect(before[1]).toBeGreaterThan(0);
  await expect(panel(page)).toHaveCount(0);

  await node(page, 'mcp-endpoint').click();
  await expect(panel(page)).toContainText('MCP endpoint');
  await expect(step(page)).toHaveAccessibleName(/^Step 4:/u);
  await expect(page.getByRole('button', { name: 'Play', exact: true }).last()).toBeVisible();
  expect(await scroll()).toEqual(before);

  await page.getByRole('button', { name: 'Next step' }).click();
  await expect(panel(page)).toContainText('Analysis graph');
  expect(await scroll()).toEqual(before);

  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  expect(await scroll()).toEqual(before);
});

test('the keyboard reaches a node, opens it and gets focus back', async ({ page }) => {
  await open(page, '?step=1');
  await node(page, 'postgres').focus();
  await page.keyboard.press('Enter');
  await expect(panel(page)).toContainText('PostgreSQL');
  await page.getByRole('button', { name: 'Close details' }).focus();
  await page.keyboard.press('Escape');
  await expect(node(page, 'postgres')).toBeFocused();

  const unnamed = await page.evaluate(() =>
    [...document.querySelectorAll('.arch button, .arch a, .arch [role=button]')].filter(
      (element) => !element.getAttribute('aria-label') && !element.textContent?.trim(),
    ).length,
  );
  expect(unnamed).toBe(0);
});

test('a link restores the view, the flow, the step and the node, paused', async ({ page }) => {
  await page.clock.install();
  await open(page, `?view=play&flow=sign-in&step=3&node=identity-provider`);
  await expect(step(page)).toHaveAccessibleName(/^Step 3:/u);
  await expect(panel(page)).toContainText('Identity provider');
  await page.clock.runFor(30_000);
  await expect(step(page)).toHaveAccessibleName(/^Step 3:/u);

  await open(page, `?view=concepts&concept=repair-loop`);
  await expect(page.locator('.arch-concept h2')).toHaveText('Validate and repair');
  await expect(page.locator('.arch-node-active')).toHaveCount(2);

  await page.getByRole('button', { name: 'Tech stack' }).click();
  await expect(page).toHaveURL(/view=stack/u);
  await expect(page.getByRole('table')).toContainText('Next.js');
});

test('reduced motion opens paused with no moving dots, and Play still works', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await open(page);
  await page.clock.runFor(30_000);
  await expect(step(page)).toHaveAccessibleName(/^Step 1:/u);
  await expect(page.locator('.arch-dot')).toHaveCount(0);

  await page.locator('.arch-play-button').click();
  await page.clock.runFor(9_000);
  await expect(step(page)).toHaveAccessibleName(/^Step 2:/u);
  await expect(page.locator('.arch-dot')).toHaveCount(0);
});

test('on a phone only the map scrolls sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const query of ['?step=1', '?view=concepts', '?view=stack']) {
    await open(page, query);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width, query).toBeLessThanOrEqual(390);
  }
  await open(page, '?step=1');
  const map = page.locator('.arch-map');
  expect(await map.evaluate((box) => box.scrollWidth > box.clientWidth)).toBe(true);

  // The step's main node is brought into view inside the map, not by the page.
  await page.locator('.arch-timeline button').nth(3).click();
  await expect
    .poll(() =>
      node(page, 'rate-counter').evaluate((element) => {
        const box = element.getBoundingClientRect();
        return box.left >= 0 && box.right <= innerWidth;
      }),
    )
    .toBe(true);
  expect(await page.evaluate(() => [scrollX, scrollY])).toEqual([0, 0]);
});
