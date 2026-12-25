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

import { act, render, screen, waitFor } from '@testing-library/react';
import { useCallback, useRef } from 'react';
import { useTableVirtualizer } from './useTableVirtualizer';

function Harness({ showNavigation }: { showNavigation: boolean }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLTableCellElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const getItemKey = useCallback((index: number) => index, []);
  const { maxHeight, headerHeight, navigationHeight } = useTableVirtualizer(
    10,
    scrollRef,
    headerRef,
    toolbarRef,
    getItemKey,
    true
  );
  return (
    <main>
      <div data-navigation-container>
        {showNavigation && <nav data-main-navigation />}
        <div ref={toolbarRef} data-testid="toolbar" />
        <div ref={scrollRef}>
          <table>
            <thead>
              <tr>
                <th ref={headerRef}>#</th>
              </tr>
            </thead>
          </table>
        </div>
        <output data-testid="dimensions">{`${maxHeight}/${headerHeight}/${navigationHeight}`}</output>
      </div>
    </main>
  );
}

it('measures the viewport and updates when navigation or toolbar height changes', async () => {
  let toolbarHeight = 56;
  const observers: Array<{
    callback: ResizeObserverCallback;
    targets: Set<Element>;
  }> = [];
  vi.stubGlobal(
    'ResizeObserver',
    class {
      targets = new Set<Element>();
      constructor(callback: ResizeObserverCallback) {
        observers.push({ callback, targets: this.targets });
      }
      observe(element: Element) {
        this.targets.add(element);
      }
      unobserve(element: Element) {
        this.targets.delete(element);
      }
      disconnect() {}
    }
  );
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (
    this: HTMLElement
  ) {
    return this.tagName === 'MAIN' ? 600 : 400;
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement
  ) {
    if (this.hasAttribute('data-main-navigation')) return new DOMRect(0, 0, 300, 48);
    if (this.dataset.testid === 'toolbar') return new DOMRect(0, 0, 300, toolbarHeight);
    if (this.tagName === 'TH') return new DOMRect(0, 0, 300, 36);
    return new DOMRect(0, 0, 300, 400);
  });

  const { rerender, unmount } = render(<Harness showNavigation />);
  await waitFor(() => expect(screen.getByTestId('dimensions')).toHaveTextContent('440/36/48'));

  toolbarHeight = 80;
  act(() =>
    observers
      .filter(observer => observer.targets.has(screen.getByTestId('toolbar')))
      .forEach(observer => observer.callback([], {} as ResizeObserver))
  );
  expect(screen.getByTestId('dimensions')).toHaveTextContent('416/36/48');

  rerender(<Harness showNavigation={false} />);
  await waitFor(() => expect(screen.getByTestId('dimensions')).toHaveTextContent('464/36/0'));
  unmount();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
