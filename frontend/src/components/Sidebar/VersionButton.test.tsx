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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMuiTheme } from '../../lib/themes';
import { TestContext } from '../../test';
import { lightTheme } from '../App/defaultAppThemes';
import VersionButton from './VersionButton';

vi.mock('../../lib/k8s', async importOriginal => {
  const actual = await importOriginal<typeof import('../../lib/k8s')>();
  return {
    ...actual,
    getVersion: vi.fn().mockResolvedValue({
      gitVersion: 'v1.37.1+k3s1',
      gitCommit: 'example-commit',
    }),
  };
});

it('shows only an accessible icon until version details are opened', async () => {
  const queryClient = new QueryClient();
  render(
    <TestContext>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider theme={createMuiTheme(lightTheme)}>
          <VersionButton />
        </ThemeProvider>
      </QueryClientProvider>
    </TestContext>
  );

  const button = await screen.findByRole('button', { name: 'Kubernetes Version' });
  expect(screen.queryByText('v1.37.1+k3s1')).not.toBeInTheDocument();

  fireEvent.click(button);
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(screen.getByText('v1.37.1+k3s1')).toBeInTheDocument();
  expect(screen.getByText('example-commit')).toBeInTheDocument();

  fireEvent.click(screen.getByText('Close'));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});
