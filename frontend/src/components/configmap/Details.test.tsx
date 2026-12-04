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
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { createMuiTheme } from '../../lib/themes';
import { TestContext } from '../../test';
import ConfigMapDetails from './Details';

const theme = createMuiTheme({ name: 'light', base: 'light' });

const { mockDetailsGrid } = vi.hoisted(() => ({
  mockDetailsGrid: vi.fn(),
}));

vi.mock('../../lib/k8s/configMap', () => ({
  default: { kind: 'ConfigMap' },
}));

vi.mock('../common/Resource', () => ({
  DetailsGrid: (props: any) => {
    mockDetailsGrid(props);
    return null;
  },
  DataField: ({ label, value, onChange }: any) => (
    <input
      aria-label={`Value ${label}`}
      value={value}
      onChange={event => onChange(event.target.value)}
    />
  ),
}));

describe('ConfigMapDetails data groups', () => {
  it('filters, collapses, and adds rows independently for each group', async () => {
    const configMap: any = {
      data: { first: 'one', second: 'two' },
      binaryData: { encoded: 'YWJj' },
      jsonData: {},
      metadata: { name: 'example' },
    };

    render(
      <ThemeProvider theme={theme}>
        <TestContext routerMap={{ namespace: 'default', name: 'example' }}>
          <ConfigMapDetails />
        </TestContext>
      </ThemeProvider>
    );

    const props = mockDetailsGrid.mock.calls[0][0];
    const dataSection = props
      .extraSections(configMap)
      .find((section: any) => section.id === 'headlamp.configmap-data');

    render(
      <ThemeProvider theme={theme}>
        <TestContext>{dataSection.section()}</TestContext>
      </ThemeProvider>
    );

    const filters = screen.getAllByRole('textbox', { name: 'Filter by Key or Value' });
    fireEvent.change(filters[0], { target: { value: 'second' } });

    let keys = screen.getAllByRole('textbox', { name: 'Key' });
    expect(keys.map(key => (key as HTMLInputElement).value)).toEqual(['second', 'encoded']);

    fireEvent.click(screen.getByRole('button', { name: /^Collapse/ }));
    await waitFor(() => {
      keys = screen.getAllByRole('textbox', { name: 'Key' });
      expect(keys).toHaveLength(1);
      expect(keys[0]).toHaveValue('encoded');
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'Add' })[0]);
    keys = screen.getAllByRole('textbox', { name: 'Key' });
    expect(keys.map(key => (key as HTMLInputElement).value)).toEqual([
      'first',
      'second',
      '',
      'encoded',
    ]);
    expect(screen.getByRole('button', { name: /^Collapse/ })).toHaveAttribute(
      'aria-expanded',
      'true'
    );
  });
});