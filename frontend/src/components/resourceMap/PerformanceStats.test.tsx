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

import { act, render, screen } from '@testing-library/react';
import {
  addPerformanceMetric,
  clearPerformanceMetrics,
  PerformanceStats,
} from './PerformanceStats';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { count?: number }) =>
      options?.count === undefined ? key : key.replace('{{count}}', String(options.count)),
  }),
}));

vi.mock('../common/Table/useTableVirtualizer', async importOriginal => ({
  ...(await importOriginal<typeof import('../common/Table/useTableVirtualizer')>()),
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

describe('PerformanceStats subscriptions', () => {
  beforeEach(() => {
    clearPerformanceMetrics();
  });

  it('records metrics without dispatching DOM events when no panel is mounted', () => {
    const dispatchEvent = vi.spyOn(window, 'dispatchEvent');

    addPerformanceMetric({ operation: 'filterGraph', duration: 12, timestamp: 1 });

    expect(dispatchEvent).not.toHaveBeenCalled();
  });

  it('updates a mounted panel when a metric is added', () => {
    render(<PerformanceStats visible />);

    expect(screen.getByRole('status', { name: '' })).toHaveTextContent(
      'No performance data available. Interact with the graph to see metrics.'
    );

    act(() => {
      addPerformanceMetric({ operation: 'filterGraph', duration: 12, timestamp: 1 });
    });

    expect(screen.getAllByText('filterGraph')).toHaveLength(2);
    expect(screen.getByText('1 operations')).toBeInTheDocument();
  });
});
