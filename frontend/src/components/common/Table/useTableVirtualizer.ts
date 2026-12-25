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

import { useVirtualizer } from '@tanstack/react-virtual';
import { RefObject, useEffect, useState } from 'react';

/** Returns enough space for a row number and the table cell's horizontal padding. */
export function getRowNumberColumnWidth(count: number) {
  return Math.max(48, String(Math.max(0, count)).length * 8 + 32);
}

/**
 * Measures the available table viewport and virtualizes variable-height rows.
 *
 * @param count - Number of rows after sorting and filtering.
 * @param scrollRef - The table's scroll container.
 * @param headerRef - A header cell whose height represents the header row.
 * @param toolbarRef - The toolbar above the scroll container, if present.
 * @param getItemKey - Returns a stable identity for a row.
 * @param enabled - Whether the table currently has rows to virtualize.
 * @returns The virtualizer and the maximum height of the table scroll area.
 */
export function useTableVirtualizer(
  count: number,
  scrollRef: RefObject<HTMLDivElement | null>,
  headerRef: RefObject<HTMLTableCellElement | null>,
  toolbarRef: RefObject<HTMLElement | null>,
  getItemKey: (index: number) => string | number,
  enabled: boolean
) {
  const [dimensions, setDimensions] = useState({
    maxHeight: 400,
    headerHeight: 0,
    navigationHeight: 0,
  });

  useEffect(() => {
    const scrollElement = scrollRef.current;
    if (!scrollElement) return;
    const viewport =
      scrollElement.closest<HTMLElement>('.MuiDialogContent-root') ??
      scrollElement.closest<HTMLElement>('main');
    const navigationContainer = viewport?.querySelector('[data-navigation-container]');
    let navigation: HTMLElement | null = null;
    const measure = () => {
      const viewportHeight = viewport?.clientHeight || window.innerHeight;
      const navigationHeight = navigation?.getBoundingClientRect().height ?? 0;
      const toolbarHeight = toolbarRef.current?.getBoundingClientRect().height ?? 0;
      const headerHeight = headerRef.current?.getBoundingClientRect().height ?? 0;
      const next = {
        maxHeight: Math.max(120, viewportHeight - navigationHeight - toolbarHeight - 56),
        headerHeight,
        navigationHeight,
      };
      setDimensions(previous =>
        previous.maxHeight === next.maxHeight &&
        previous.headerHeight === next.headerHeight &&
        previous.navigationHeight === next.navigationHeight
          ? previous
          : next
      );
    };
    const observer = new ResizeObserver(measure);
    if (viewport) observer.observe(viewport);
    if (toolbarRef.current) observer.observe(toolbarRef.current);
    if (headerRef.current) observer.observe(headerRef.current);

    const updateNavigation = () => {
      const next =
        navigationContainer?.querySelector<HTMLElement>('[data-main-navigation]') ?? null;
      if (next !== navigation) {
        if (navigation) observer.unobserve(navigation);
        navigation = next;
        if (navigation) observer.observe(navigation);
      }
      measure();
    };
    const mutationObserver = new MutationObserver(updateNavigation);
    if (navigationContainer) mutationObserver.observe(navigationContainer, { childList: true });
    window.addEventListener('resize', measure);
    updateNavigation();

    return () => {
      observer.disconnect();
      mutationObserver.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [enabled, scrollRef, headerRef, toolbarRef]);

  const virtualizer = useVirtualizer({
    count,
    enabled,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 44,
    getItemKey,
    overscan: 5,
    scrollMargin: dimensions.headerHeight,
    initialRect: { height: 400, width: 800 },
  });

  return { virtualizer, ...dimensions };
}
