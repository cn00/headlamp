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
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import IconButton from '@mui/material/IconButton';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import _ from 'lodash';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch } from 'react-redux';
import { useParams } from 'react-router-dom';
import ConfigMap from '../../lib/k8s/configMap';
import { clusterAction } from '../../redux/clusterActionSlice';
import { AppDispatch } from '../../redux/stores/store';
import EmptyContent from '../common/EmptyContent';
import { DataField, DetailsGrid } from '../common/Resource';
import { SectionBox } from '../common/SectionBox';
import SectionHeader from '../common/SectionHeader';
import { NameValueTable, NameValueTableRow } from '../common/SimpleTable';

interface ConfigMapDataRow {
  id: string;
  key: string;
  value: string;
}

function toRows(data: Record<string, string>): ConfigMapDataRow[] {
  return Object.entries(data).map(([key, value], index) => ({
    id: `existing-${index}`,
    key,
    value,
  }));
}

function toRecord(rows: ConfigMapDataRow[]): Record<string, string> {
  return Object.fromEntries(rows.map(({ key, value }) => [key, value]));
}

function hasInvalidKeys(rows: ConfigMapDataRow[]): boolean {
  return rows.some(
    (row, index) =>
      !row.key.trim() || rows.some((other, otherIndex) => otherIndex !== index && other.key === row.key)
  );
}

function ConfigMapDataGroup({
  title,
  emptyMessage,
  rows,
  onRowsChange,
  onAdd,
}: {
  title: string;
  emptyMessage: string;
  rows: ConfigMapDataRow[];
  onRowsChange: (rows: ConfigMapDataRow[]) => void;
  onAdd: () => void;
}) {
  const { t } = useTranslation(['translation']);
  const [filter, setFilter] = React.useState('');
  const [collapsed, setCollapsed] = React.useState(false);
  const normalizedFilter = filter.trim().toLowerCase();
  const filteredRows = rows.filter(
    row =>
      row.key.toLowerCase().includes(normalizedFilter) ||
      row.value.toLowerCase().includes(normalizedFilter)
  );

  const handleAdd = () => {
    setFilter('');
    setCollapsed(false);
    onAdd();
  };

  const tableRows: NameValueTableRow[] = filteredRows.map(row => {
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
            onRowsChange(
              rows.map(current =>
                current.id === row.id ? { ...current, key: event.target.value } : current
              )
            )
          }
        />
      ),
      value: (
        <DataField
          label={row.key}
          disableLabel
          value={row.value}
          onChange={(newValue: string) =>
            onRowsChange(
              rows.map(current =>
                current.id === row.id ? { ...current, value: newValue } : current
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
          title={title}
          headerStyle="subsection"
          titleSideActions={[
            <Tooltip key="collapse" title={collapsed ? t('Expand') : t('Collapse')}>
              <IconButton
                size="small"
                aria-label={
                  collapsed
                    ? t('Expand {{ group }}', { group: title })
                    : t('Collapse {{ group }}', { group: title })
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
          <EmptyContent>{emptyMessage}</EmptyContent>
        ) : filteredRows.length === 0 ? (
          <EmptyContent>{t('No matching data')}</EmptyContent>
        ) : (
          <NameValueTable rows={tableRows} />
        )}
      </Collapse>
    </SectionBox>
  );
}

function ConfigMapDataSection({ item }: { item: ConfigMap }) {
  const { t } = useTranslation(['translation']);
  const dispatch: AppDispatch = useDispatch();

  const [dataRows, setDataRows] = React.useState(() => toRows(_.cloneDeep(item.data || {})));
  const [binaryDataRows, setBinaryDataRows] = React.useState(() =>
    toRows(_.cloneDeep(item.binaryData || {}))
  );
  const [isDirty, setIsDirty] = React.useState(false);
  const lastDataRef = React.useRef(_.cloneDeep(item.data || {}));
  const lastBinaryDataRef = React.useRef(_.cloneDeep(item.binaryData || {}));
  const nextRowId = React.useRef(0);

  const updateDataRows = (nextRows: ConfigMapDataRow[]) => {
    setDataRows(nextRows);
    setIsDirty(
      !_.isEqual(toRecord(nextRows), lastDataRef.current) ||
        !_.isEqual(toRecord(binaryDataRows), lastBinaryDataRef.current)
    );
  };

  const updateBinaryDataRows = (nextRows: ConfigMapDataRow[]) => {
    setBinaryDataRows(nextRows);
    setIsDirty(
      !_.isEqual(toRecord(dataRows), lastDataRef.current) ||
        !_.isEqual(toRecord(nextRows), lastBinaryDataRef.current)
    );
  };

  React.useEffect(() => {
    const newData = _.cloneDeep(item.data || {});
    if (!isDirty && !_.isEqual(newData, lastDataRef.current)) {
      setDataRows(toRows(newData));
      lastDataRef.current = newData;
    }
    const newBinaryData = _.cloneDeep(item.binaryData || {});
    if (!isDirty && !_.isEqual(newBinaryData, lastBinaryDataRef.current)) {
      setBinaryDataRows(toRows(newBinaryData));
      lastBinaryDataRef.current = newBinaryData;
    }
  }, [item.data, item.binaryData, isDirty]);

  const handleSave = () => {
    const data = toRecord(dataRows);
    const binaryData = toRecord(binaryDataRows);
    const updatedConfigMap = { ...item.jsonData, data, binaryData };
    dispatch(
      clusterAction(() => item.update(updatedConfigMap), {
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
    lastBinaryDataRef.current = _.cloneDeep(binaryData);
    setIsDirty(false);
  };

  const addDataRow = () => {
    updateDataRows([...dataRows, { id: `new-${nextRowId.current++}`, key: '', value: '' }]);
  };

  const addBinaryDataRow = () => {
    updateBinaryDataRows([
      ...binaryDataRows,
      { id: `new-${nextRowId.current++}`, key: '', value: '' },
    ]);
  };

  return (
    <>
      <ConfigMapDataGroup
        title={t('translation|Data')}
        emptyMessage={t('No data in this config map')}
        rows={dataRows}
        onRowsChange={updateDataRows}
        onAdd={addDataRow}
      />
      <ConfigMapDataGroup
        title={t('translation|Binary Data')}
        emptyMessage={t('No binary data in this config map')}
        rows={binaryDataRows}
        onRowsChange={updateBinaryDataRows}
        onAdd={addBinaryDataRow}
      />
      {(binaryDataRows.length + dataRows.length > 0 || isDirty) && (
        <SectionBox display="flex" justifyContent="flex-end">
          <Button
            variant="contained"
            color="primary"
            onClick={handleSave}
            disabled={hasInvalidKeys(dataRows) || hasInvalidKeys(binaryDataRows) || !isDirty}
          >
            {t('translation|Save')}
          </Button>
        </SectionBox>
      )}
    </>
  );
}

export default function ConfigDetails(props: {
  name?: string;
  namespace?: string;
  cluster?: string;
}) {
  const params = useParams<{ namespace: string; name: string }>();
  const { name = params.name, namespace = params.namespace, cluster } = props;

  return (
    <DetailsGrid
      resourceType={ConfigMap}
      name={name}
      namespace={namespace}
      cluster={cluster}
      withEvents
      extraSections={item =>
        item && [
          {
            id: 'headlamp.configmap-data',
            section: () => <ConfigMapDataSection item={item} />,
          },
        ]
      }
    />
  );
}
