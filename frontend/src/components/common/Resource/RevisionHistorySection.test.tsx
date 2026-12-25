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

import { ThemeProvider } from '@mui/material/styles';
import { render, screen } from '@testing-library/react';
import Deployment from '../../../lib/k8s/deployment';
import { createMuiTheme } from '../../../lib/themes';
import { TestContext } from '../../../test';
import RevisionHistorySection from './RevisionHistorySection';

vi.mock('../Table/useTableVirtualizer', async importOriginal => ({
  ...(await importOriginal<typeof import('../Table/useTableVirtualizer')>()),
  useTableVirtualizer: (count: number) => ({
    maxHeight: 400,
    headerHeight: 0,
    navigationHeight: 0,
    virtualizer: {
      getVirtualItems: () =>
        Array.from({ length: count }, (_, index) => ({
          index,
          key: index,
          start: index * 44,
          end: (index + 1) * 44,
        })),
      getTotalSize: () => count * 44,
      measureElement: vi.fn(),
      measure: vi.fn(),
    },
  }),
}));

it('keeps revision details visible in the scrolling table', async () => {
  const deployment = new Deployment(Deployment.getBaseObject());
  vi.spyOn(deployment, 'getRevisionHistory').mockResolvedValue([
    { revision: 3, createdAt: '2025-01-01T00:00:00Z', images: ['example:v3'], isCurrent: true },
  ]);
  render(
    <TestContext>
      <ThemeProvider theme={createMuiTheme({ name: 'light', base: 'light' })}>
        <RevisionHistorySection resource={deployment} />
      </ThemeProvider>
    </TestContext>
  );

  expect(await screen.findByText('example:v3')).toBeVisible();
  expect(screen.getByText('Current')).toBeVisible();
  expect(screen.getByRole('status', { name: 'Count' })).toHaveTextContent('1');
});
