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

import AddIcon from '@mui/icons-material/Add';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import IconButton from '@mui/material/IconButton';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import { Base64 } from 'js-base64';
import _ from 'lodash';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch } from 'react-redux';
import { useParams } from 'react-router-dom';
import Secret from '../../lib/k8s/secret';
import { clusterAction } from '../../redux/clusterActionSlice';
import { AppDispatch } from '../../redux/stores/store';
import EmptyContent from '../common/EmptyContent';
import { DetailsGrid, SecretField } from '../common/Resource';
import { SectionBox } from '../common/SectionBox';
import SectionHeader from '../common/SectionHeader';
import { NameValueTable, NameValueTableRow } from '../common/SimpleTable';

interface SecretDataRow {
  id: string;
  key: string;
  value: string;
}

interface SecretDataSectionProps {
  /** The Secret resource whose data fields are displayed and edited. */
  item: Secret;
}

function toRows(data: Record<string, string>): SecretDataRow[] {
  return Object.entries(data).map(([key, value], index) => ({
    id: `existing-${index}`,
    key,
    value,
  }));
}

function toRecord(rows: SecretDataRow[]): Record<string, string> {
  return Object.fromEntries(rows.map(({ key, value }) => [key, value]));
}

function hasInvalidKeys(rows: SecretDataRow[]): boolean {
  return rows.some(
    (row, index) =>
      !row.key.trim() ||
      rows.some((other, otherIndex) => otherIndex !== index && other.key === row.key)
  );
}

function decodeValue(value: string): string {
  try {
    return Base64.decode(value);
  } catch {
    return '';
  }
}

function SecretDataSection({ item }: SecretDataSectionProps) {
  const { t } = useTranslation();
  const dispatch: AppDispatch = useDispatch();

  const [rows, setRows] = React.useState(() => toRows(_.cloneDeep(item.data || {})));
  const [isDirty, setIsDirty] = React.useState(false);
  const lastDataRef = React.useRef<Record<string, string>>(_.cloneDeep(item.data || {}));
  const nextRowId = React.useRef(0);
  const [filter, setFilter] = React.useState('');
  const [collapsed, setCollapsed] = React.useState(false);
  const normalizedFilter = filter.trim().toLowerCase();
  const filteredRows = rows.filter(row => {
    const plainValue = decodeValue(row.value);
    return (
      row.key.toLowerCase().includes(normalizedFilter) ||
      plainValue.toLowerCase().includes(normalizedFilter)
    );
  });

  React.useEffect(() => {
    const newData = _.cloneDeep(item.data || {});
    if (!isDirty && !_.isEqual(newData, lastDataRef.current)) {
      setRows(toRows(newData));
      lastDataRef.current = newData;
    }
  }, [item.data, isDirty]);

  const updateRows = (nextRows: SecretDataRow[]) => {
    setRows(nextRows);
    setIsDirty(!_.isEqual(toRecord(nextRows), lastDataRef.current));
  };

  const handleSave = () => {
    const data = toRecord(rows);
    const updatedSecret = { ...item.jsonData, data };
    dispatch(
      clusterAction(() => item.update(updatedSecret), {
        startMessage: t('translation|Applying changes to {{ itemName }}…', {
          itemName: item.metadata.name,
        }),
        cancelledMessage: t('translation|Cancelled changes to {{ itemName }}.', {
          itemName: item.metadata.name,
        }),
        successMessage: t('translation|Applied changes to {{ itemName }}.', {
          itemName: item.metadata.name,
        }),
        errorMessage: t('translation|Failed to apply changes to {{ itemName }}.', {
          itemName: item.metadata.name,
        }),
      })
    );
    lastDataRef.current = _.cloneDeep(data);
    setIsDirty(false);
  };

  const handleAdd = () => {
    setFilter('');
    setCollapsed(false);
    updateRows([...rows, { id: `new-${nextRowId.current++}`, key: '', value: '' }]);
  };

  const mainRows: NameValueTableRow[] = filteredRows.map(row => {
    const keyIsInvalid =
      !row.key.trim() || rows.some(other => other.id !== row.id && other.key === row.key);

    return {
      name: (
        <TextField
          inputProps={{ 'aria-label': t('Key') }}
          value={row.key}
          error={keyIsInvalid}
          helperText={keyIsInvalid ? t('Key must be unique and non-empty') : undefined}
          variant="standard"
          fullWidth
          onChange={event =>
            updateRows(
              rows.map(current =>
                current.id === row.id ? { ...current, key: event.target.value } : current
              )
            )
          }
        />
      ),
      nameID: row.key,
      value: (
        <SecretField
          value={row.value}
          nameID={row.key}
          onChange={(event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
            updateRows(
              rows.map(current =>
                current.id === row.id
                  ? { ...current, value: Base64.encode(event.target.value) }
                  : current
              )
            )
          }
        />
      ),
    };
  });

  return (
    <SectionBox
      title={
        <SectionHeader
          title={t('translation|Data')}
          headerStyle="subsection"
          titleSideActions={[
            <Tooltip key="collapse" title={collapsed ? t('Expand') : t('Collapse')}>
              <IconButton
                size="small"
                aria-label={
                  collapsed
                    ? t('Expand {{ group }}', { group: t('translation|Data') })
                    : t('Collapse {{ group }}', { group: t('translation|Data') })
                }
                aria-expanded={!collapsed}
                onClick={() => setCollapsed(current => !current)}
              >
                {collapsed ? <ExpandMoreIcon /> : <ExpandLessIcon />}
              </IconButton>
            </Tooltip>,
            <Tooltip key="add" title={t('Add')}>
              <IconButton size="small" aria-label={t('Add')} onClick={handleAdd}>
                <AddIcon />
              </IconButton>
            </Tooltip>,
          ]}
          actions={[
            <TextField
              key="filter"
              size="small"
              value={filter}
              placeholder={t('Filter by Key or Value')}
              inputProps={{ 'aria-label': t('Filter by Key or Value') }}
              onChange={event => setFilter(event.target.value)}
              sx={{ width: { xs: '100%', sm: 360 } }}
            />,
          ]}
        />
      }
    >
      <Collapse in={!collapsed}>
        {rows.length === 0 ? (
          <EmptyContent>{t('No data in this secret')}</EmptyContent>
        ) : filteredRows.length === 0 ? (
          <EmptyContent>{t('No matching data')}</EmptyContent>
        ) : (
          <NameValueTable rows={mainRows} />
        )}
      </Collapse>
      {(rows.length > 0 || isDirty) && (
        <Box mt={2} display="flex" justifyContent="flex-end">
          <Button
            variant="contained"
            color="primary"
            onClick={handleSave}
            disabled={hasInvalidKeys(rows) || !isDirty}
          >
            {t('translation|Save')}
          </Button>
        </Box>
      )}
    </SectionBox>
  );
}

export default function SecretDetails(props: {
  name?: string;
  namespace?: string;
  cluster?: string;
}) {
  const params = useParams<{ namespace: string; name: string }>();
  const { name = params.name, namespace = params.namespace, cluster } = props;
  const { t } = useTranslation();

  return (
    <DetailsGrid
      resourceType={Secret}
      name={name}
      namespace={namespace}
      cluster={cluster}
      withEvents
      extraInfo={item =>
        item && [
          {
            name: t('translation|Type'),
            value: item.type,
          },
        ]
      }
      extraSections={item =>
        item && [
          {
            id: 'headlamp.secrets-data',
            section: () => <SecretDataSection item={item} />,
          },
        ]
      }
    />
  );
}
