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

import { Icon } from '@iconify/react';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Collapse from '@mui/material/Collapse';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import SimpleTable from '../common/SimpleTable';

export interface PerformanceMetric {
  operation: string;
  duration: number;
  timestamp: number;
  details?: Record<string, any>;
}

interface PerformanceStatsProps {
  /** Whether to show the performance stats panel */
  visible?: boolean;
  /** Callback to toggle visibility */
  onToggle?: () => void;
}

/**
 * Maximum number of performance metrics to keep in memory
 */
const MAX_METRICS = 100;

/**
 * Global performance metrics store
 *
 * Uses a fixed-size array (MAX_METRICS) to prevent unbounded memory growth.
 */
const performanceMetrics: PerformanceMetric[] = [];
const performanceMetricListeners = new Set<() => void>();

function notifyPerformanceMetricListeners() {
  performanceMetricListeners.forEach(listener => listener());
}

/**
 * Add a performance metric to the global store
 */
export function addPerformanceMetric(metric: PerformanceMetric) {
  performanceMetrics.push(metric);

  // Keep only the last MAX_METRICS entries to prevent unbounded growth
  if (performanceMetrics.length > MAX_METRICS) {
    performanceMetrics.shift();
  }

  notifyPerformanceMetricListeners();
}

/**
 * Get the latest metrics
 */
export function getLatestMetrics(count: number = 10): PerformanceMetric[] {
  return performanceMetrics.slice(-count).reverse();
}

/**
 * Clear all metrics
 */
export function clearPerformanceMetrics() {
  performanceMetrics.length = 0;
  notifyPerformanceMetricListeners();
}

/**
 * Performance stats display component
 */
export function PerformanceStats({ visible = false, onToggle }: PerformanceStatsProps) {
  const { t } = useTranslation();
  const [metrics, setMetrics] = useState<PerformanceMetric[]>([]);
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    const updateMetrics = () => {
      setMetrics(getLatestMetrics(20));
    };

    // Initial load
    updateMetrics();

    performanceMetricListeners.add(updateMetrics);
    return () => {
      performanceMetricListeners.delete(updateMetrics);
    };
  }, []);

  if (!visible) {
    return null;
  }

  // Calculate summary statistics
  const summary = metrics.reduce((acc, metric) => {
    if (!acc[metric.operation]) {
      acc[metric.operation] = { total: 0, count: 0, avg: 0, min: Infinity, max: 0 };
    }
    const stats = acc[metric.operation];
    stats.total += metric.duration;
    stats.count += 1;
    stats.avg = stats.total / stats.count;
    stats.min = Math.min(stats.min, metric.duration);
    stats.max = Math.max(stats.max, metric.duration);
    return acc;
  }, {} as Record<string, { total: number; count: number; avg: number; min: number; max: number }>);

  const getPerformanceColor = (duration: number, operation: string) => {
    // Thresholds vary by operation
    const thresholds = {
      filterGraph: { good: 50, warning: 100 },
      groupGraph: { good: 100, warning: 200 },
      applyGraphLayout: { good: 200, warning: 500 },
      default: { good: 50, warning: 100 },
    };

    const threshold = thresholds[operation as keyof typeof thresholds] || thresholds.default;

    if (duration < threshold.good) return 'success';
    if (duration < threshold.warning) return 'warning';
    return 'error';
  };

  return (
    <Paper
      elevation={3}
      sx={{
        position: 'fixed',
        bottom: 16,
        right: 16,
        width: 600,
        maxHeight: '80vh',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 1300,
      }}
    >
      <Box
        sx={{
          p: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: 1,
          borderColor: 'divider',
          cursor: 'pointer',
        }}
        onClick={() => setExpanded(!expanded)}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Icon icon="mdi:speedometer" width="24" />
          <Typography variant="h6">{t('Performance Stats')}</Typography>
          <Chip label={t('{{count}} operations', { count: metrics.length })} size="small" />
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <IconButton
            size="small"
            aria-label={expanded ? t('Collapse') : t('Expand')}
            onClick={e => {
              e.stopPropagation();
              setExpanded(!expanded);
            }}
          >
            <Icon icon={expanded ? 'mdi:chevron-down' : 'mdi:chevron-up'} width="24" />
          </IconButton>
          {onToggle && (
            <IconButton
              size="small"
              aria-label={t('Close')}
              onClick={e => {
                e.stopPropagation();
                onToggle();
              }}
            >
              <Icon icon="mdi:close" width="24" />
            </IconButton>
          )}
        </Box>
      </Box>

      <Collapse in={expanded}>
        <Box sx={{ maxHeight: 'calc(80vh - 80px)', overflow: 'auto' }}>
          {/* Summary Statistics */}
          {Object.keys(summary).length > 0 && (
            <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}>
              <Typography variant="subtitle2" gutterBottom>
                {t('Summary (last {{count}} operations)', { count: metrics.length })}
              </Typography>
              <SimpleTable
                data={Object.entries(summary).map(([operation, stats]) => ({
                  operation,
                  ...stats,
                }))}
                sx={{ maxHeight: 'calc(80vh - 160px)' }}
                columns={[
                  { label: t('Operation'), datum: 'operation' },
                  {
                    label: t('Avg'),
                    cellProps: { align: 'right' },
                    getter: row => (
                      <Chip
                        label={`${row.avg.toFixed(1)}ms`}
                        size="small"
                        color={getPerformanceColor(row.avg, row.operation)}
                      />
                    ),
                  },
                  {
                    label: t('Min'),
                    cellProps: { align: 'right' },
                    getter: row => `${row.min.toFixed(1)}ms`,
                  },
                  {
                    label: t('Max'),
                    cellProps: { align: 'right' },
                    getter: row => `${row.max.toFixed(1)}ms`,
                  },
                  { label: t('Count'), cellProps: { align: 'right' }, datum: 'count' },
                ]}
              />
            </Box>
          )}

          {/* Recent Operations */}
          <Box sx={{ p: 2 }}>
            <Box
              sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}
            >
              <Typography variant="subtitle2">{t('Recent Operations')}</Typography>
              <Chip
                label={t('Clear')}
                size="small"
                onClick={clearPerformanceMetrics}
                icon={<Icon icon="mdi:delete" />}
              />
            </Box>
            <SimpleTable
              data={metrics}
              sx={{ maxHeight: 'calc(80vh - 160px)' }}
              emptyMessage={t(
                'No performance data available. Interact with the graph to see metrics.'
              )}
              columns={[
                {
                  label: t('Time'),
                  getter: (metric: PerformanceMetric) =>
                    new Date(metric.timestamp).toLocaleTimeString(),
                },
                { label: t('Operation'), datum: 'operation' },
                {
                  label: t('Duration'),
                  cellProps: { align: 'right' },
                  getter: (metric: PerformanceMetric) => (
                    <Chip
                      label={`${metric.duration.toFixed(1)}ms`}
                      size="small"
                      color={getPerformanceColor(metric.duration, metric.operation)}
                    />
                  ),
                },
                {
                  label: t('Details'),
                  getter: (metric: PerformanceMetric) =>
                    metric.details && (
                      <Typography variant="caption" sx={{ fontSize: '0.7rem' }}>
                        {Object.entries(metric.details)
                          .map(([key, value]) => `${key}: ${value}`)
                          .join(', ')}
                      </Typography>
                    ),
                },
              ]}
            />
          </Box>
        </Box>
      </Collapse>
    </Paper>
  );
}
