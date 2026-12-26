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

import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useLocation } from 'react-router-dom';
import { vi } from 'vitest';
import reducers from '../../redux/reducers/reducers';
import { TestContext } from '../../test';
import NavigationTabs from './NavigationTabs';
import { DefaultSidebars } from './sidebarSlice';
import { useSidebarItems } from './useSidebarItems';

vi.mock('./useSidebarItems', () => ({
  useSidebarItems: vi.fn(),
}));

vi.mock('../../lib/router', () => ({
  getRoute: vi.fn().mockReturnValue(undefined),
  createRouteURL: vi.fn().mockReturnValue('/mock-path'),
}));

vi.mock('../../lib/router/getRoute', () => ({
  getRoute: (name: string) => (name === 'workloads' ? {} : undefined),
}));

describe('NavigationTabs', () => {
  const mockStore = (selectedItem: string | null) => {
    return configureStore({
      reducer: reducers,
      preloadedState: {
        sidebar: {
          entries: {},
          filters: [],
          homeFilters: [],
          selected: { item: selectedItem, sidebar: DefaultSidebars.IN_CLUSTER },
          isVisible: true,
          isSidebarOpen: false,
        },
      },
    });
  };

  it('renders level 1 tabs correctly and highlights the correct active tab when some tabs are hidden', () => {
    const mockItems = [
      {
        name: 'network',
        label: 'Network',
        subList: [
          {
            name: 'services',
            label: 'Services',
            hide: false,
          },
          {
            name: 'endpoints',
            label: 'Endpoints',
            hide: true,
          },
          {
            name: 'NetworkPolicies',
            label: 'Network Policies',
            hide: false,
          },
        ],
      },
    ];

    vi.mocked(useSidebarItems).mockReturnValue(mockItems);

    const store = mockStore('NetworkPolicies');

    render(
      <TestContext store={store}>
        <NavigationTabs />
      </TestContext>
    );

    expect(screen.getByRole('navigation', { name: 'Main Navigation' })).toHaveStyle({
      position: 'sticky',
      top: '0px',
      zIndex: '1',
    });

    // Services should be rendered as a tab
    const servicesTab = screen.getByRole('tab', { name: 'Services' });
    expect(servicesTab).toBeInTheDocument();
    expect(servicesTab).toHaveAttribute('aria-selected', 'false');

    // Endpoints should not be rendered as a tab since it is hidden
    expect(screen.queryByRole('tab', { name: 'Endpoints' })).not.toBeInTheDocument();

    // Network Policies should be rendered as a tab and should be selected
    const netPoliciesTab = screen.getByRole('tab', { name: 'Network Policies' });
    expect(netPoliciesTab).toBeInTheDocument();
    expect(netPoliciesTab).toHaveAttribute('aria-selected', 'true');
  });

  it('keeps both navigation levels in the same sticky container', () => {
    vi.mocked(useSidebarItems).mockReturnValue([
      {
        name: 'network',
        label: 'Network',
        subList: [
          {
            name: 'policies',
            label: 'Policies',
            subList: [{ name: 'networkPolicies', label: 'Network Policies' }],
          },
        ],
      },
    ]);

    render(
      <TestContext store={mockStore('networkPolicies')}>
        <NavigationTabs />
      </TestContext>
    );

    const navigation = screen.getByRole('navigation', { name: 'Main Navigation' });
    expect(navigation).toHaveStyle({ position: 'sticky', top: '0px' });
    expect(within(navigation).getAllByRole('tablist')).toHaveLength(2);
  });

  const workloads = {
    name: 'workloads',
    label: 'Workloads',
    url: '/workloads/dashboard',
    useClusterURL: true,
    subList: [
      {
        name: 'workloadDashboard',
        label: 'Overview',
        url: '/workloads/dashboard',
        useClusterURL: true,
      },
      { name: 'Pods', label: 'Pods', url: '/pods' },
      { name: 'Deployments', label: 'Deployments', url: '/deployments' },
    ],
  };

  it.each([
    ['workloads', 'Workloads'],
    ['workloadDashboard', 'Overview'],
    ['Pods', 'Pods'],
  ])('shows Overview before Workloads with %s selected', (selectedItem, selectedLabel) => {
    vi.mocked(useSidebarItems).mockReturnValue([workloads]);
    render(
      <TestContext store={mockStore(selectedItem)}>
        <NavigationTabs />
      </TestContext>
    );

    expect(screen.getAllByRole('tab').map(tab => tab.textContent)).toEqual([
      'Overview',
      'Workloads',
      'Pods',
      'Deployments',
    ]);
    expect(screen.getByRole('tab', { name: selectedLabel })).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });

  it('keeps the original destinations after swapping the tabs', () => {
    vi.mocked(useSidebarItems).mockReturnValue([workloads]);
    function LocationProbe() {
      return <output>{useLocation().pathname}</output>;
    }
    render(
      <TestContext store={mockStore('Pods')}>
        <NavigationTabs />
        <LocationProbe />
      </TestContext>
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }));
    expect(screen.getByText('/workloads/dashboard')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Workloads' }));
    expect(screen.getByText('/workloads')).toBeInTheDocument();
  });

  it('does not reorder workloads when the overview is hidden', () => {
    vi.mocked(useSidebarItems).mockReturnValue([
      { ...workloads, subList: [{ ...workloads.subList[0], hide: true }, workloads.subList[1]] },
    ]);
    render(
      <TestContext store={mockStore('workloads')}>
        <NavigationTabs />
      </TestContext>
    );

    expect(screen.getAllByRole('tab').map(tab => tab.textContent)).toEqual(['Workloads', 'Pods']);
  });
});
