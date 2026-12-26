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
import { parse } from 'yaml';

test('edits an existing deployment with synchronized form and YAML', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('useSimpleEditor', 'true');
    localStorage.removeItem('storybook-edit-patch');
    const originalFetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (init?.method === 'PATCH' && url.includes('/deployments/my-deployment')) {
        if (typeof init.body !== 'string') throw new Error('Expected a JSON patch body');
        localStorage.setItem('storybook-edit-patch', init.body);
        return Promise.resolve(
          new Response(JSON.stringify({ apiVersion: 'apps/v1', kind: 'Deployment' }), {
            headers: { 'Content-Type': 'application/json' },
          })
        );
      }
      return originalFetch(input, init);
    };
  });
  await page.goto('/iframe.html?id=resource-editbutton--deployment-with-form&viewMode=story');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('tab', { name: 'Form' }).click();

  const form = page.locator('[aria-label="Resource form"]');
  const replicas = form.getByRole('spinbutton', { name: 'Replicas' });
  const save = page.getByRole('button', { name: 'Save & Apply' });
  await expect(replicas).toHaveValue('2');
  await expect(form.getByRole('textbox', { name: 'Name', exact: true })).toBeDisabled();
  await expect(form.getByRole('textbox', { name: 'Namespace' })).toBeDisabled();
  await expect(form.getByRole('textbox', { name: 'Selector' })).toBeDisabled();
  await expect(save).toBeDisabled();
  await replicas.fill('3');
  await expect(save).toBeEnabled();

  await page.getByRole('tab', { name: 'Editor' }).click();
  const editor = page.locator('textarea[aria-label$=" Code"]');
  const resource = parse(await editor.inputValue());
  expect(resource.spec.replicas).toBe(3);
  expect(resource.spec.template.metadata.annotations.preserved).toBe('yes');
  expect(resource.spec.template.spec.containers[0].env).toEqual([{ name: 'KEEP', value: 'yes' }]);
  resource.spec.template.spec.containers[0].image = 'busybox:2';
  await editor.fill(JSON.stringify(resource, null, 2));
  await page.getByRole('tab', { name: 'Form' }).click();
  await expect(form.getByRole('textbox', { name: 'Container image' })).toHaveValue('busybox:2');

  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Are you sure?' })
    .getByRole('button', { name: 'Yes' })
    .click();
  await expect(replicas).toHaveValue('2');
  await expect(form.getByRole('textbox', { name: 'Container image' })).toHaveValue('busybox:1');
  await expect(save).toBeDisabled();
  await replicas.fill('5');
  await save.click();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('storybook-edit-patch')), {
      timeout: 20_000,
    })
    .not.toBeNull();
  const patch = JSON.parse(
    (await page.evaluate(() => localStorage.getItem('storybook-edit-patch')))!
  );
  expect(patch).toEqual([{ op: 'replace', path: '/spec/replicas', value: 5 }]);
});

test('allows an existing pod image to change without editing immutable fields', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem('useSimpleEditor', 'true');
    localStorage.removeItem('storybook-pod-patch');
    const originalFetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (init?.method === 'PATCH' && url.includes('/pods/my-pod')) {
        if (typeof init.body !== 'string') throw new Error('Expected a JSON patch body');
        localStorage.setItem('storybook-pod-patch', init.body);
        return Promise.resolve(
          new Response(JSON.stringify({ apiVersion: 'v1', kind: 'Pod' }), {
            headers: { 'Content-Type': 'application/json' },
          })
        );
      }
      return originalFetch(input, init);
    };
  });
  await page.goto('/iframe.html?id=resource-editbutton--custom-style&viewMode=story');
  await page.getByRole('menuitem', { name: 'Edit', exact: true }).click();
  await page.getByRole('tab', { name: 'Form' }).click();
  const form = page.locator('[aria-label="Resource form"]');
  await expect(form.getByRole('textbox', { name: 'Name', exact: true })).toBeDisabled();
  await expect(form.getByRole('textbox', { name: 'Node Name' })).toBeDisabled();
  await expect(form.getByRole('textbox', { name: 'Container name' })).toBeDisabled();
  await expect(form.getByRole('button', { name: 'Add container' })).toBeDisabled();
  const image = form.getByRole('textbox', { name: 'Container image' });
  const save = page.getByRole('button', { name: 'Save & Apply' });
  await image.fill('');
  await expect(save).toBeDisabled();
  await image.fill('busybox:2');
  await expect(save).toBeEnabled();
  await save.click();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('storybook-pod-patch')), {
      timeout: 20_000,
    })
    .not.toBeNull();
  const patch = JSON.parse(
    (await page.evaluate(() => localStorage.getItem('storybook-pod-patch')))!
  );
  expect(patch).toEqual([{ op: 'replace', path: '/spec/containers/0/image', value: 'busybox:2' }]);
});

test('keeps the existing editor for resources without a form', async ({ page }) => {
  await page.goto('/iframe.html?id=resource-editbutton--default&viewMode=story');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Editor' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Form' })).toHaveCount(0);
});
