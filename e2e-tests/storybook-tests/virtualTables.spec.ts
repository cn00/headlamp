/*
 * Copyright 2025 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { expect, test } from '@playwright/test';

for (const story of ['table--reflect-in-url', 'simpletable--reflect-in-url']) {
  test(`${story} keeps headers and counts visible while scrolling`, async ({ page }) => {
    await page.goto(`/iframe.html?id=${story}&viewMode=story`, {
      waitUntil: 'domcontentloaded',
    });

    const table = page.locator('#storybook-root table');
    const scrollArea = table.locator('..');
    const header = table.getByRole('columnheader').first();
    const count = page.getByRole('status', { name: 'Count' });
    await expect(count).toContainText('50');
    await expect(table.getByText('Name 0', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /next page/i })).toHaveCount(0);

    const before = await header.boundingBox();
    const scrollBefore = await scrollArea.boundingBox();
    expect(before).not.toBeNull();
    expect(scrollBefore).not.toBeNull();
    const metrics = await scrollArea.evaluate(element => ({
      clientHeight: element.clientHeight,
      scrollHeight: element.scrollHeight,
    }));
    expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);
    expect(
      await table.locator('tbody tr[data-selected], tbody tr[aria-rowindex]').count()
    ).toBeLessThan(50);

    await table.focus();
    await page.keyboard.press('PageDown');
    await expect.poll(() => scrollArea.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
    await scrollArea.evaluate(element => {
      element.scrollTop = element.scrollHeight;
    });
    await expect(table.getByText('Name 49', { exact: true })).toBeVisible();
    const after = await header.boundingBox();
    const scrollAfter = await scrollArea.boundingBox();
    expect(after).not.toBeNull();
    expect(scrollAfter).not.toBeNull();
    expect(Math.abs(after!.y - scrollAfter!.y - (before!.y - scrollBefore!.y))).toBeLessThan(2);
    await expect(count).toContainText('50');
  });
}

test('shows filtered and total row counts', async ({ page }) => {
  await page.goto('/iframe.html?id=table--reflect-in-url&viewMode=story');
  const count = page.getByRole('status', { name: 'Count' });
  await expect(count).toContainText('50');
  await page.getByRole('button', { name: 'Show/Hide search' }).click();
  await page.locator('#table-search-field').fill('Name 49');
  await expect(count).toHaveText('Count: 1 / 50');
});

test('scrolls navigation tabs horizontally with a vertical mouse wheel', async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 300 });
  await page.goto('/iframe.html?id=tabs--overflow-tabs&viewMode=story');

  const scroller = page.locator('.MuiTabs-scroller');
  await expect(scroller).toBeVisible();
  await expect
    .poll(() => scroller.evaluate(element => element.scrollWidth > element.clientWidth))
    .toBe(true);

  const box = await scroller.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.wheel(0, 500);
  await expect.poll(() => scroller.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
});

test('virtualizes a large table with variable-height rows', async ({ page }) => {
  await page.goto('/iframe.html?id=table--virtualized-variable-height&viewMode=story');
  const table = page.locator('#storybook-root table');
  const scrollArea = table.locator('..');
  const count = page.getByRole('status', { name: 'Count' });
  await expect(count).toContainText('1,000');
  await expect(table.getByText('Virtual row 1', { exact: true })).toBeVisible();
  expect(await table.locator('tbody tr[data-selected]').count()).toBeLessThan(50);

  await scrollArea.evaluate(element => {
    element.scrollTop = element.scrollHeight;
  });
  await expect(table.getByText('Virtual row 1000', { exact: true })).toBeVisible();
  const lastNumber = table.locator('tbody td[data-index="999"]');
  await expect(lastNumber).toHaveText('1000');
  expect(
    await lastNumber.evaluate(element => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return range.getClientRects().length;
    })
  ).toBe(1);
  expect(await table.locator('tbody tr[data-selected]').count()).toBeLessThan(50);
  const rows = await table.locator('tbody td[data-index]').evaluateAll(cells =>
    cells.map(cell => {
      const { top, bottom } = cell.getBoundingClientRect();
      return { top, bottom };
    })
  );
  for (let index = 1; index < rows.length; index++) {
    expect(rows[index].top).toBeGreaterThanOrEqual(rows[index - 1].bottom - 1);
  }
});

test('keeps a split activity above the sticky list toolbar', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (
        /\/clusters\/minikube\/api\/v1\/pods(?:\?|$)/.test(url) &&
        (!init?.method || init.method === 'GET')
      ) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              kind: 'PodList',
              metadata: { resourceVersion: '1' },
              items: [
                {
                  apiVersion: 'v1',
                  kind: 'Pod',
                  metadata: { name: 'test-pod', namespace: 'default', uid: 'test-pod' },
                  spec: { containers: [] },
                  status: { phase: 'Running' },
                },
              ],
            }),
            { headers: { 'Content-Type': 'application/json' } }
          )
        );
      }
      return originalFetch(input, init);
    };
  });
  await page.goto('/iframe.html?id=app-layout--with-split-activity&viewMode=story');
  const drawer = page.getByRole('complementary', { name: 'Test details' });
  await expect(drawer).toBeVisible();
  const searchButton = page.locator('main').getByRole('button', { name: 'Show/Hide search' });
  await expect(searchButton).toBeAttached();
  await searchButton.dispatchEvent('click');
  const search = page.locator('#table-search-field');
  await expect(search).toBeVisible();

  const overlap = await page.evaluate(() => {
    const input = document.querySelector('#table-search-field')!;
    const surface = document.querySelector('[aria-label="Test details"] > div')!;
    const toolbar = input.getBoundingClientRect();
    const drawerBounds = surface.getBoundingClientRect();
    const left = Math.max(toolbar.left, drawerBounds.left);
    const right = Math.min(toolbar.right, drawerBounds.right);
    const top = Math.max(toolbar.top, drawerBounds.top);
    const bottom = Math.min(toolbar.bottom, drawerBounds.bottom);
    if (left >= right || top >= bottom) return { overlaps: false, drawerOnTop: false };
    const front = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    return { overlaps: true, drawerOnTop: surface.contains(front) };
  });
  expect(overlap).toEqual({ overlaps: true, drawerOnTop: true });
  const namespaceSelector = page.getByRole('combobox', { name: 'Namespaces' });
  await namespaceSelector.click();
  const namespaceList = page.getByRole('listbox').last();
  await expect(namespaceList).toBeVisible();
  const namespaceZIndex = await namespaceList.evaluate(element => {
    const popper = element.closest('.MuiPopper-root');
    return popper ? Number(getComputedStyle(popper).zIndex) : 0;
  });
  const activityZIndex = await drawer.evaluate(element => {
    const surface = element.querySelector(':scope > div');
    return surface ? Number(getComputedStyle(surface).zIndex) : 0;
  });
  expect(namespaceZIndex).toBeGreaterThan(activityZIndex);
  await page.keyboard.press('Escape');
  const activityZ = await drawer.evaluate(element => {
    const surface = element.querySelector(':scope > div');
    return surface ? getComputedStyle(surface).zIndex : null;
  });
  expect(Number(activityZ)).toBeGreaterThanOrEqual(1300);

  const close = drawer.getByRole('button', { name: 'Close', exact: true });
  await expect(close).toBeVisible();
  expect(
    await close.evaluate(button => {
      const rect = button.getBoundingClientRect();
      const front = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      return button.contains(front);
    })
  ).toBe(true);
  await drawer.getByRole('button', { name: 'Close test activity' }).click();
  await expect(drawer).not.toBeVisible();
  await search.fill('test');
});

test('loads further pods by scrolling and enables select-all only after completion', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window);
    let completed = false;
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/selfsubjectaccessreviews')) {
        return Promise.resolve(
          new Response(JSON.stringify({ status: { allowed: true } }), {
            headers: { 'Content-Type': 'application/json' },
          })
        );
      }
      if (
        /\/clusters\/minikube\/api\/v1\/pods(?:\?|$)/.test(url) &&
        (!init?.method || init.method === 'GET')
      ) {
        const next = new URL(url).searchParams.has('continue');
        const items = Array.from({ length: next ? 5 : completed ? 40 : 35 }, (_, index) => {
          const number = index + (next ? 35 : 0);
          return {
            apiVersion: 'v1',
            kind: 'Pod',
            metadata: {
              name: `batch-pod-${number}`,
              namespace: 'default',
              uid: `batch-${number}`,
              resourceVersion: '1',
              creationTimestamp: '2025-01-01T00:00:00Z',
            },
            spec: { containers: [], nodeName: 'test-node' },
            status: { phase: 'Running', conditions: [], containerStatuses: [] },
          };
        });
        const metadata =
          next || completed
            ? { resourceVersion: '1' }
            : { resourceVersion: '1', continue: 'next-page', remainingItemCount: 5 };
        if (next) completed = true;
        return Promise.resolve(
          new Response(
            JSON.stringify({
              kind: 'PodList',
              apiVersion: 'v1',
              metadata,
              items,
            }),
            { headers: { 'Content-Type': 'application/json' } }
          )
        );
      }
      return originalFetch(input, init);
    };
  });
  await page.goto('/iframe.html?id=app-layout--with-cluster-route&viewMode=story', {
    waitUntil: 'commit',
    timeout: 60_000,
  });
  const table = page.locator('main table:visible');
  const scrollArea = table.locator('..');
  const count = page.getByRole('status', { name: 'Count' });
  const selectAll = table.getByRole('checkbox', { name: 'Toggle select all' });
  await expect(count).toContainText('35 of ~40', { timeout: 60_000 });
  const expandSidebar = page.getByRole('button', { name: 'Expand sidebar' }).first();
  if (await expandSidebar.isVisible()) await expandSidebar.click();
  const title = page.locator('main').getByRole('heading', { name: 'Pods', level: 1 });
  await expect(title).toBeVisible();
  await expect(selectAll).toBeDisabled();
  const bounds = await scrollArea.evaluate(element => {
    const main = element.closest('main')!;
    const footer = element.nextElementSibling!;
    return {
      mainBottom: main.getBoundingClientRect().bottom,
      footerBottom: footer.getBoundingClientRect().bottom,
    };
  });
  expect(bounds.footerBottom).toBeLessThanOrEqual(bounds.mainBottom + 1);
  await scrollArea.evaluate(element => {
    element.scrollTop = element.scrollHeight;
  });
  await expect(count).toHaveText('Count: 40', { timeout: 30_000 });
  await expect(selectAll).toBeEnabled();

  await selectAll.check();
  await scrollArea.evaluate(element => {
    element.scrollTop = 0;
  });
  const firstRow = table.getByRole('row', { name: /batch-pod-0/ });
  await expect(firstRow.getByRole('checkbox', { name: 'Toggle select row' })).toBeChecked();
  await scrollArea.evaluate(element => {
    element.scrollTop = element.scrollHeight;
  });
  const lastRow = table.getByRole('row', { name: /batch-pod-39/ });
  await expect(lastRow).toBeVisible();
  await expect(lastRow.getByRole('checkbox', { name: 'Toggle select row' })).toBeChecked();
  await selectAll.uncheck();
  await page.getByRole('button', { name: 'Show/Hide search' }).click();
  await page.locator('#table-search-field').fill('batch-pod-3');
  await expect(count).toHaveText('Count: 11 / 40');
  await selectAll.check();
  await expect(
    table.getByRole('row', { name: /batch-pod-39/ }).getByRole('checkbox')
  ).toBeChecked();
  await expect(count).toHaveText('Count: 11 / 11 / 40');
  const clearSelection = page.getByRole('button', { name: 'Clear selection' });
  const deleteItems = page.getByRole('button', { name: 'Delete items' });
  const filterButton = page.getByRole('button', { name: 'Show/Hide filters' });
  const searchButton = page.getByRole('button', { name: 'Show/Hide search' });
  const searchInput = page.locator('#table-search-field');
  const createButton = page.getByRole('button', { name: 'Create Pod' });
  await expect(deleteItems).toBeVisible();
  await expect(filterButton).toBeVisible();
  await expect(createButton).toBeVisible();
  const clearBounds = await clearSelection.boundingBox();
  const deleteBounds = await deleteItems.boundingBox();
  const filterBounds = await filterButton.boundingBox();
  const searchButtonBounds = await searchButton.boundingBox();
  const searchInputBounds = await searchInput.boundingBox();
  const createBounds = await createButton.boundingBox();
  const headerBounds = await table.getByRole('columnheader').first().boundingBox();
  const titleBounds = await title.boundingBox();
  expect(clearBounds).not.toBeNull();
  expect(deleteBounds).not.toBeNull();
  expect(filterBounds).not.toBeNull();
  expect(searchButtonBounds).not.toBeNull();
  expect(searchInputBounds).not.toBeNull();
  expect(createBounds).not.toBeNull();
  expect(headerBounds).not.toBeNull();
  expect(titleBounds).not.toBeNull();
  expect(Math.abs(titleBounds!.x - headerBounds!.x)).toBeLessThan(20);
  expect(titleBounds!.x + titleBounds!.width).toBeLessThan(searchInputBounds!.x);
  expect(searchInputBounds!.x + searchInputBounds!.width).toBeLessThan(searchButtonBounds!.x);
  expect(searchButtonBounds!.x + searchButtonBounds!.width).toBeLessThanOrEqual(createBounds!.x);
  expect(createBounds!.x).toBeLessThan(clearBounds!.x);
  expect(Math.abs(clearBounds!.y - deleteBounds!.y)).toBeLessThan(3);
  expect(Math.abs(clearBounds!.y - filterBounds!.y)).toBeLessThan(3);
  expect(clearBounds!.y + clearBounds!.height).toBeLessThanOrEqual(headerBounds!.y + 1);
  await deleteItems.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await clearSelection.hover();
  await expect(page.getByRole('tooltip', { name: 'Clear selection' })).toBeVisible();
  await expect(clearSelection.locator('svg')).toHaveCount(1);
  await clearSelection.click();
  await expect(count).toHaveText('Count: 11 / 40');
  await expect(selectAll).not.toBeChecked();
  await page.getByRole('button', { name: 'Clear search' }).click();
  await searchButton.click();
  await expect(searchInput).not.toBeVisible();
  await page.getByRole('button', { name: 'Shrink sidebar' }).first().click();
  await expect(title.locator('span')).toHaveCSS('position', 'absolute');
});
