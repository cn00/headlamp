/*
 * Copyright 2026 The Kubernetes Authors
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

test('narrow global search covers and restores the namespace selector', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 800 });
  await page.goto('/iframe.html?id=app-layout--with-cluster-route&viewMode=story');

  const namespaceSelector = page.getByRole('combobox', { name: 'Namespaces' });
  await expect(namespaceSelector).toBeVisible();
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const search = page.getByPlaceholder('Search resources, pages, clusters by name');
  await expect(search).toBeVisible();
  await expect(search).toHaveAttribute('autocomplete', 'off', { timeout: 30_000 });
  expect(
    await namespaceSelector.evaluate(input => {
      const root = input.closest('.MuiAutocomplete-root')!;
      const rect = root.getBoundingClientRect();
      const top = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      return root.contains(top);
    })
  ).toBe(false);

  await search.fill('deployment');
  await page.keyboard.press('Escape');
  await expect(search).not.toBeVisible();
  await expect(namespaceSelector).toBeVisible();
});

test('compact namespaces selector keeps its searchable multi-select below', async ({ page }) => {
  await page.goto('/iframe.html?id=namespacesautocomplete--some&viewMode=story');
  const selector = page.getByRole('combobox', { name: 'Namespaces' });
  const root = page.locator('.MuiAutocomplete-root');
  const expectCompactGap = async () => {
    const gap = await root.evaluate(element => {
      const label = element.querySelector('.MuiTypography-root')!.getBoundingClientRect();
      const arrow = element
        .querySelector('.MuiAutocomplete-popupIndicator')!
        .getBoundingClientRect();
      return arrow.left - label.right;
    });
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThanOrEqual(12);
  };
  await expect(selector).toHaveAttribute('placeholder', 'All namespaces');
  await expect(page.locator('label[for="namespaces-filter"]')).toHaveCount(0);
  await expect(root.locator('fieldset')).toHaveCount(0);
  const compact = await root.boundingBox();
  expect(compact).not.toBeNull();
  expect(compact!.width).toBeLessThan(200);

  await selector.click();
  const list = page.getByRole('listbox');
  await expect(list).toBeVisible();
  const opened = await root.boundingBox();
  const options = await list.boundingBox();
  expect(opened).not.toBeNull();
  expect(options).not.toBeNull();
  expect(options!.y).toBeGreaterThanOrEqual(opened!.y + opened!.height - 1);
  await selector.fill('kube');
  await expect(page.getByRole('option', { name: 'default' })).toHaveCount(0);
  await selector.fill('');
  await page.getByRole('option', { name: 'default' }).click();
  await page.keyboard.press('Escape');
  await expect(selector).toHaveCSS('opacity', '0');
  await expectCompactGap();
  await root.click();
  await page.getByRole('option', { name: 'kube-system' }).click();
  await expect(page.getByRole('option', { name: 'default' })).toHaveAttribute(
    'aria-selected',
    'true'
  );
  await expect(page.getByRole('option', { name: 'kube-system' })).toHaveAttribute(
    'aria-selected',
    'true'
  );
  await selector.fill('def');
  await expect(page.getByRole('option', { name: 'default' })).toHaveAttribute(
    'aria-selected',
    'true'
  );
  await expect(page.getByRole('option', { name: 'kube-system' })).toHaveCount(0);
  await selector.fill('');
  await page.keyboard.press('Escape');
  await expect(list).not.toBeVisible();
  await expect(root).toContainText('kube-system');
  await expectCompactGap();
  await root.click();
  await expect(page.getByRole('option', { name: 'default' })).toHaveAttribute(
    'aria-selected',
    'true'
  );
  await expect(page.getByRole('option', { name: 'kube-system' })).toHaveAttribute(
    'aria-selected',
    'true'
  );
  await root.hover();
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(selector).toHaveAttribute('placeholder', 'All namespaces');
});

for (const width of [800, 1200]) {
  test(`cluster search opens in the toolbar with single-select options below at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/iframe.html?id=app-layout--multi-cluster&viewMode=story');
    const trigger = page.getByRole('button', { name: /minikube.*production/i });
    await expect(trigger).toBeVisible();
    const triggerElement = await trigger.elementHandle();
    const triggerBounds = await triggerElement?.boundingBox();
    await trigger.click();

    const search = page.getByRole('textbox', { name: 'Choose cluster' });
    const searchGroup = search.locator(
      'xpath=ancestor::div[contains(@class,"MuiFormControl-root")]'
    );
    const list = page.getByRole('listbox', { name: 'Choose cluster' });
    await expect(search).toBeFocused();
    await expect(list).toBeVisible();
    await expect
      .poll(async () => {
        const input = await searchGroup.boundingBox();
        const anchor = await triggerElement?.boundingBox();
        return input && anchor ? Math.abs(input.x - anchor.x) : Infinity;
      })
      .toBeLessThan(20);
    const searchBounds = await search.boundingBox();
    const searchGroupBounds = await searchGroup.boundingBox();
    const listBounds = await list.boundingBox();
    const openedBounds = await triggerElement?.boundingBox();
    expect(triggerBounds).not.toBeNull();
    expect(searchBounds).not.toBeNull();
    expect(searchGroupBounds).not.toBeNull();
    expect(listBounds).not.toBeNull();
    expect(openedBounds).toBeTruthy();
    expect(Math.abs(searchGroupBounds!.x - openedBounds!.x)).toBeLessThan(20);
    expect(
      Math.abs(
        searchGroupBounds!.x + searchGroupBounds!.width - openedBounds!.x - openedBounds!.width
      )
    ).toBeLessThan(20);
    expect(searchBounds!.y).toBeLessThan(triggerBounds!.y + triggerBounds!.height);
    expect(listBounds!.y).toBeGreaterThanOrEqual(triggerBounds!.y + triggerBounds!.height - 1);
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(list).not.toBeVisible();
    await trigger.click();
    await expect(search).toBeFocused();
    await search.fill('production');
    await expect(list.getByRole('option')).toHaveCount(1);
    await expect(list.getByRole('option')).toContainText('production');
    await search.press('ArrowDown');
    await expect(search).toHaveAttribute('aria-activedescendant', 'production');
    await search.press('Enter');
    await expect(list).not.toBeVisible();
  });
}

test('compact cluster search stays usable in the mobile menu', async ({ page }) => {
  await page.setViewportSize({ width: 500, height: 800 });
  await page.goto('/iframe.html?id=app-layout--multi-cluster&viewMode=story');
  await page.getByRole('button', { name: /show more/i }).click();
  await page.getByRole('button', { name: /minikube.*production/i }).click();

  const search = page.getByRole('textbox', { name: 'Choose cluster' });
  const list = page.getByRole('listbox', { name: 'Choose cluster' });
  await expect(search).toBeFocused();
  await expect(page.locator('label[for="cluster-chooser-filter"]')).toHaveCount(0);
  await expect(
    search
      .locator('xpath=ancestor::div[contains(@class,"MuiFormControl-root")]')
      .locator('fieldset')
  ).toHaveCount(0);
  await search.fill('production');
  await expect(list.getByRole('option')).toHaveCount(1);
  await search.press('ArrowDown');
  await search.press('Enter');
  await expect(list).not.toBeVisible();
});

test('cluster selector popover is above split activities', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto('/iframe.html?id=app-layout--multi-cluster&viewMode=story');
  const trigger = page.getByRole('button', { name: /minikube.*production/i });
  await trigger.click();
  const list = page.getByRole('listbox', { name: 'Choose cluster' });
  await expect(list).toBeVisible();
  const popoverZIndex = await list.evaluate(element => {
    const popover = element.closest('.MuiPopover-root') ?? element.closest('[role="presentation"]');
    return popover ? Number(getComputedStyle(popover).zIndex) : 0;
  });
  expect(popoverZIndex).toBeGreaterThanOrEqual(1400);
});
