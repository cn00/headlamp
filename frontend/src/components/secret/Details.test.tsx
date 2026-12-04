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
import { Base64 } from 'js-base64';
import { vi } from 'vitest';
import { createMuiTheme } from '../../lib/themes';
import { TestContext } from '../../test';
import SecretDetails from './Details';

const theme = createMuiTheme({ name: 'light', base: 'light' });

const { mockDetailsGrid } = vi.hoisted(() => ({
  mockDetailsGrid: vi.fn(),
}));

vi.mock('react-i18next', async importOriginal => {
  const actual: any = await importOriginal();

  return {
    ...actual,
    useTranslation: () => ({
      t: (key: string) => key.split('|').pop() ?? key,
    }),
  };
});

vi.mock('../../lib/k8s/secret', () => ({
  default: { kind: 'Secret' },
}));

vi.mock('../common/Resource', () => ({
  DetailsGrid: (props: any) => {
    mockDetailsGrid(props);
    return null;
  },
  SecretField: ({ value, onChange }: any) => (
    <input aria-label="Secret value" value={value} onChange={onChange} />
  ),
}));

describe('SecretDetails data section', () => {
  beforeEach(() => {
    mockDetailsGrid.mockReset();
  });

  it('filters decoded values and allows adding a valid key after expanding', async () => {
    const secret: any = {
      data: {
        username: Base64.encode('admin'),
        token: Base64.encode('my-secret-token'),
      },
      jsonData: {},
      metadata: { name: 'example' },
    };

    render(
      <ThemeProvider theme={theme}>
        <TestContext routerMap={{ namespace: 'default', name: 'example' }}>
          <SecretDetails />
        </TestContext>
      </ThemeProvider>
    );

    const props = mockDetailsGrid.mock.calls[0][0];
    const dataSection = props
      .extraSections(secret)
      .find((section: any) => section.id === 'headlamp.secrets-data');

    render(
      <ThemeProvider theme={theme}>
        <TestContext>{dataSection.section()}</TestContext>
      </ThemeProvider>
    );

    fireEvent.change(screen.getByRole('textbox', { name: 'Filter by Key or Value' }), {
      target: { value: 'my-secret' },
    });
    let keys = screen.getAllByRole('textbox', { name: 'Key' });
    expect(keys).toHaveLength(1);
    expect(keys[0]).toHaveValue('token');

    fireEvent.click(screen.getByRole('button', { name: /^Collapse/ }));
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Key' })).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    keys = screen.getAllByRole('textbox', { name: 'Key' });
    expect(keys.map(key => (key as HTMLInputElement).value)).toEqual(['username', 'token', '']);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    fireEvent.change(keys[2], { target: { value: 'new-key' } });
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });
});