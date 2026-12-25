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
});
