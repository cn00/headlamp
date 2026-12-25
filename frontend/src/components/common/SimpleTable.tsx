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

import { Icon, InlineIcon } from '@iconify/react';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import { Theme } from '@mui/material/styles';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { SxProps } from '@mui/system';
import { visuallyHidden } from '@mui/utils';
import React from 'react';
import { useTranslation } from 'react-i18next';
import Empty from './EmptyContent';
import Loader from './Loader';
import { getRowNumberColumnWidth, useTableVirtualizer } from './Table/useTableVirtualizer';

type sortFunction = (arg1: any, arg2: any) => number;
type getterFunction = (arg: any) => any;

interface SimpleTableColumn {
  label: string;
  header?: React.ReactNode;
  gridTemplate?: number | string;
  cellProps?: {
    [propName: string]: any;
  };
  sort?: sortFunction | getterFunction | boolean;
}

export interface SimpleTableDatumColumn extends SimpleTableColumn {
  datum: string;
}

export interface SimpleTableGetterColumn extends SimpleTableColumn {
  getter: (...args: any[]) => React.ReactNode;
}

export interface SimpleTableProps {
  columns: (SimpleTableGetterColumn | SimpleTableDatumColumn)[];
  data:
    | {
        [dataProp: string]: any;
        [dataProp: number]: any;
      }[]
    | null
    | undefined;
  filterFunction?: ((...args: any[]) => boolean) | null;
  /** @deprecated Built-in tables no longer paginate. */
  rowsPerPage?: number[];
  emptyMessage?: string;
  errorMessage?: string | null;
  defaultSortingColumn?: number;
  noTableHeader?: boolean;
  /** @deprecated Built-in tables no longer store pagination in the URL. */
  reflectInURL?: string | boolean;
  /** @deprecated Built-in tables no longer paginate. */
  page?: number;
  /** @deprecated Built-in tables no longer paginate. */
  showPagination?: boolean;
  /** The style for the table */
  className?: string;
  sx?: SxProps<Theme>;
}

interface ColumnSortButtonProps {
  isDefaultSorted: boolean;
  isIncreasingOrder: boolean;
  clickHandler: (isIncreasingOrder: boolean) => void;
}

function ColumnSortButtons(props: ColumnSortButtonProps) {
  const { t } = useTranslation();
  const { isDefaultSorted, isIncreasingOrder, clickHandler } = props;
  return isDefaultSorted ? (
    <Tooltip
      title={isIncreasingOrder ? t('translation|Sort descending') : t('translation|Sort ascending')}
    >
      <IconButton
        aria-label={
          isIncreasingOrder ? t('translation|Sort descending') : t('translation|Sort ascending')
        }
        size="small"
        onClick={() => clickHandler(!isIncreasingOrder)}
      >
        <Icon icon={isIncreasingOrder ? 'mdi:arrow-up' : 'mdi:arrow-down'} />
      </IconButton>
    </Tooltip>
  ) : (
    <Tooltip title={t('translation|Sort ascending')}>
      <IconButton
        aria-label={t('translation|Sort ascending')}
        size="small"
        onClick={() => clickHandler(true)}
      >
        <Icon icon="mdi:swap-vertical" />
      </IconButton>
    </Tooltip>
  );
}

export default function SimpleTable(props: SimpleTableProps) {
  const {
    columns,
    data,
    filterFunction = null,
    emptyMessage = null,
    errorMessage = null,
    defaultSortingColumn,
    noTableHeader = false,
    className,
    sx,
  } = props;
  const [currentData, setCurrentData] = React.useState(data);
  const [displayData, setDisplayData] = React.useState(data);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const headerRef = React.useRef<HTMLTableCellElement>(null);
  const toolbarRef = React.useRef<HTMLDivElement>(null);
  const rowNumberWidth = getRowNumberColumnWidth(displayData?.length ?? 0);
  const gridTemplateColumns = React.useMemo(() => {
    const columnsTemplates = columns.map(column => column.gridTemplate || 1);
    const templates: string[] = [];
    columnsTemplates.forEach(template => {
      if (typeof template === 'number') {
        templates.push(`${template}fr`);
      } else if (typeof template === 'string') {
        templates.push(template);
      }
    });

    return `${rowNumberWidth}px ${templates.join(' ')}`;
  }, [columns, rowNumberWidth]);
  const [isIncreasingOrder, setIsIncreasingOrder] = React.useState(
    !defaultSortingColumn || defaultSortingColumn > 0
  );
  // We use a -1 value here if no sorting should be done by default.
  const [sortColIndex, setSortColIndex] = React.useState(
    defaultSortingColumn ? Math.abs(defaultSortingColumn) - 1 : -1
  );
  const { t } = useTranslation();

  React.useEffect(
    () => {
      if (currentData === data) {
        return;
      }

      setCurrentData(data);
      setDisplayData(getSortData() || data);
    },
    // eslint-disable-next-line
    [data, currentData]
  );

  function defaultSortingFunction(column: SimpleTableDatumColumn | SimpleTableGetterColumn) {
    const sort = column?.sort;
    function defaultSortingReal(item1: any, item2: any) {
      let getterFunc = (column as SimpleTableGetterColumn).getter;
      if (!!sort && typeof sort === 'function') {
        getterFunc = sort;
      }
      // If instead of a getter function, we have a datum, then we use it to fetch the values for
      // comparison.
      const datum = (column as SimpleTableDatumColumn).datum;
      if (!getterFunc && !!datum) {
        getterFunc = (item: any) => item[datum];
      }
      const value1 = getterFunc(item1) as any;
      const value2 = getterFunc(item2) as any;

      const isNullish1 = value1 === null || value1 === undefined;
      const isNullish2 = value2 === null || value2 === undefined;

      if (isNullish1 && isNullish2) {
        return 0;
      }
      if (isNullish1) {
        return 1;
      }
      if (isNullish2) {
        return -1;
      }

      let compareValue = 0;
      if (value1 < value2) {
        compareValue = -1;
      } else if (value1 > value2) {
        compareValue = 1;
      }

      return compareValue * (isIncreasingOrder ? 1 : -1);
    }

    return defaultSortingReal;
  }

  function getSortData() {
    if (!data || sortColIndex < 0) {
      return null;
    }
    let applySort = undefined;
    const columnAskingForSort = columns[sortColIndex];
    const sortFunction = columnAskingForSort?.sort;

    if (
      (typeof sortFunction === 'boolean' && sortFunction) ||
      (typeof sortFunction === 'function' && sortFunction.length === 1)
    ) {
      setDisplayData(data.slice().sort(defaultSortingFunction(columnAskingForSort)));
      return;
    }

    if (typeof sortFunction === 'function') {
      applySort = (arg1: any, arg2: any) => {
        const orderChanger = isIncreasingOrder ? 1 : -1;
        return (sortFunction(arg1, arg2) as number) * orderChanger;
      };
      const sortedData = data.slice().sort(applySort);
      return sortedData;
    }
  }

  React.useEffect(
    () => {
      const sortedData = getSortData();
      if (!sortedData) {
        return;
      }
      setDisplayData(sortedData);
    },
    // eslint-disable-next-line
    [sortColIndex, isIncreasingOrder, currentData]
  );

  const emptyMsg = emptyMessage || t('No data to be shown.');
  const isEmpty = displayData !== null && (!currentData || currentData.length === 0);
  const statusMsg = isEmpty ? emptyMsg : '';

  // Defer status text by one render so NVDA always sees a change ('' → message).
  const [announcedStatus, setAnnouncedStatus] = React.useState('');
  React.useEffect(() => {
    setAnnouncedStatus(statusMsg);
  }, [statusMsg]);

  const filteredData = (displayData ?? []).filter(item => !filterFunction || filterFunction(item));
  const previousFilteredData = React.useRef<typeof filteredData>();
  const getItemKey = React.useCallback((index: number) => index, []);
  const { virtualizer, maxHeight, headerHeight } = useTableVirtualizer(
    filteredData.length,
    scrollRef,
    headerRef,
    toolbarRef,
    getItemKey,
    !!currentData?.length
  );
  React.useEffect(() => {
    const previous = previousFilteredData.current;
    if (
      !previous ||
      previous.length !== filteredData.length ||
      filteredData.some((item, index) => item !== previous[index])
    ) {
      previousFilteredData.current = filteredData;
      virtualizer.measure();
    }
  }, [filteredData, virtualizer]);
  const virtualRows = virtualizer.getVirtualItems();
  const topPadding = Math.max(0, (virtualRows[0]?.start ?? headerHeight) - headerHeight);
  const bottomPadding = Math.max(
    0,
    virtualizer.getTotalSize() - ((virtualRows.at(-1)?.end ?? headerHeight) - headerHeight)
  );
  const countFooter = (
    <Box
      sx={{
        display: 'flex',
        justifyContent: 'flex-end',
        alignItems: 'center',
        minHeight: 40,
        px: 2,
      }}
    >
      <Typography
        component="output"
        aria-label={t('translation|Count')}
        variant="caption"
        color="text.secondary"
      >
        {t('translation|Count')}:{' '}
        {filteredData.length === (displayData?.length ?? 0)
          ? filteredData.length.toLocaleString()
          : `${filteredData.length.toLocaleString()} / ${(
              displayData?.length ?? 0
            ).toLocaleString()}`}
      </Typography>
    </Box>
  );

  let content;
  if (displayData === null) {
    if (!!errorMessage) {
      content = <Empty color="error">{errorMessage}</Empty>;
    } else {
      content = <Loader title={t('Loading table data')} />;
    }
  } else {
    function sortClickHandler(isIncreasingOrder: boolean, index: number) {
      setIsIncreasingOrder(isIncreasingOrder);
      setSortColIndex(index);
    }

    if (!currentData || currentData.length === 0) {
      content = (
        <Paper variant="outlined">
          <Empty>{emptyMsg}</Empty>
          {countFooter}
        </Paper>
      );
    } else {
      content = (
        <Paper variant="outlined">
          <TableContainer
            ref={scrollRef}
            data-virtual-table-scroll
            className={className}
            sx={{
              maxHeight,
              overflow: 'auto',
              backgroundColor: 'background.default',
              ...sx,
            }}
          >
            <Table
              aria-rowcount={filteredData.length + (noTableHeader ? 0 : 1)}
              tabIndex={0}
              sx={theme => ({
                minWidth: '100%',
                width: 'auto',
                display: 'grid',
                gridTemplateColumns: gridTemplateColumns || '1fr',
                background: theme.palette.background.default,
                [theme.breakpoints.down('sm')]: {
                  overflowX: 'auto', // make it responsive
                },
                '& .MuiTableCell-root': {
                  borderColor: theme.palette.divider,
                  padding: '8px 16px 7px 16px',
                  [theme.breakpoints.down('sm')]: {
                    padding: '15px 24px 15px 16px',
                  },
                  width: '100%',
                  wordWrap: 'break-word',
                },
                '& .MuiTableBody-root': {
                  '& .MuiTableRow-root:last-child': {
                    '& .MuiTableCell-root': {
                      borderBottom: 'none',
                    },
                  },
                },
                '& .MuiTableCell-head': {
                  position: 'sticky',
                  top: 0,
                  zIndex: 2,
                  overflow: 'hidden',
                  textOverflow: 'unset',
                  whiteSpace: 'nowrap',
                  color: theme.palette.tables?.head?.text ?? theme.palette.text.primary,
                  background: theme.palette.background.muted ?? theme.palette.background.paper,
                  width: '100%',
                  minWidth: 'max-content',
                },
                '& .MuiTableHead-root, & .MuiTableRow-root, & .MuiTableBody-root': {
                  display: 'contents',
                },
              })}
              size="small"
            >
              {!noTableHeader && (
                <TableHead>
                  <TableRow>
                    <TableCell ref={headerRef} scope="col">
                      #
                    </TableCell>
                    {columns.map(({ label, header, cellProps = {}, sort }, i) => {
                      const { className = '', ...otherProps } = cellProps;
                      return (
                        <TableCell
                          key={`tabletitle_${i}`}
                          className={className}
                          sx={theme => ({
                            fontWeight: 'bold',
                            paddingBottom: theme.spacing(0.5),
                            ...(sort ? { whiteSpace: 'nowrap' } : {}),
                          })}
                          {...otherProps}
                        >
                          {header || label}
                          {sort && (
                            <ColumnSortButtons
                              isIncreasingOrder={Boolean(isIncreasingOrder)}
                              isDefaultSorted={sortColIndex === i}
                              clickHandler={(isIncreasingOrder: boolean) =>
                                sortClickHandler(isIncreasingOrder, i)
                              }
                            />
                          )}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                </TableHead>
              )}
              <TableBody>
                {filteredData.length > 0 ? (
                  <>
                    {topPadding > 0 && (
                      <TableRow aria-hidden="true">
                        <TableCell
                          style={{
                            gridColumn: '1 / -1',
                            height: topPadding,
                            padding: 0,
                            border: 0,
                          }}
                        />
                      </TableRow>
                    )}
                    {virtualRows.map(virtualRow => {
                      const row = filteredData[virtualRow.index];
                      return (
                        <TableRow
                          key={virtualRow.key}
                          aria-rowindex={virtualRow.index + (noTableHeader ? 1 : 2)}
                        >
                          <TableCell ref={virtualizer.measureElement} data-index={virtualRow.index}>
                            {virtualRow.index + 1}
                          </TableCell>
                          {columns.map((col, i) => {
                            const { cellProps = {} } = col;
                            return (
                              <TableCell key={`cell_${i}`} {...cellProps}>
                                {i === 0 && row.color && (
                                  <React.Fragment>
                                    <InlineIcon
                                      icon="mdi:square"
                                      color={row.color}
                                      height="15"
                                      width="15"
                                    />
                                    &nbsp;
                                  </React.Fragment>
                                )}
                                {'datum' in col ? row[col.datum] : col.getter(row)}
                              </TableCell>
                            );
                          })}
                        </TableRow>
                      );
                    })}
                    {bottomPadding > 0 && (
                      <TableRow aria-hidden="true">
                        <TableCell
                          style={{
                            gridColumn: '1 / -1',
                            height: bottomPadding,
                            padding: 0,
                            border: 0,
                          }}
                        />
                      </TableRow>
                    )}
                  </>
                ) : (
                  <TableRow>
                    <TableCell style={{ gridColumn: `span ${columns.length + 1}` }}>
                      <Empty>{t('No data matching the filter criteria.')}</Empty>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
          {countFooter}
        </Paper>
      );
    }
  }

  return (
    <>
      <Box role="status" aria-live="polite" aria-atomic="true" sx={visuallyHidden}>
        {announcedStatus}
      </Box>
      {content}
    </>
  );
}

// For legacy reasons.
export * from './NameValueTable';
