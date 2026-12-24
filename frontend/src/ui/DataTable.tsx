import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../utils/cn';
import { IconButton } from './Button';
import { TableSkeleton } from './States';

/**
 * Data table.
 *
 * One implementation for every register in the application: complaints,
 * indicators, evidence, reviews, audit entries. Columns declare their own
 * responsive visibility so a 12-column register degrades to four meaningful
 * columns on a 360px handset instead of scrolling sideways forever.
 */

export interface Column<T> {
  key: string;
  header: React.ReactNode;
  render: (row: T, index: number) => React.ReactNode;
  align?: 'left' | 'right' | 'center';
  hideBelow?: 'sm' | 'md' | 'lg' | 'xl';
  width?: string;
  className?: string;
  headerClassName?: string;
}

const HIDE_BELOW: Record<NonNullable<Column<unknown>['hideBelow']>, string> = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
  xl: 'hidden xl:table-cell',
};

const ALIGN: Record<'left' | 'right' | 'center', string> = {
  left: 'text-left',
  right: 'text-right',
  center: 'text-center',
};

export interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  loading?: boolean;
  empty?: React.ReactNode;
  onRowClick?: (row: T) => void;
  density?: 'compact' | 'comfortable';
  className?: string;
  caption?: string;
  skeletonRows?: number;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  empty,
  onRowClick,
  density = 'comfortable',
  className,
  caption,
  skeletonRows = 6,
}: DataTableProps<T>) {
  if (loading) {
    return (
      <div className={className} aria-busy="true">
        <TableSkeleton rows={skeletonRows} columns={Math.min(columns.length, 5)} />
      </div>
    );
  }

  if (!rows.length) {
    return <div className={className}>{empty}</div>;
  }

  return (
    <div className={cn('w-full overflow-x-auto', className)}>
      <table className="w-full border-collapse text-[12.5px]">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="border-b border-line">
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                style={column.width ? { width: column.width } : undefined}
                className={cn(
                  'whitespace-nowrap px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-dim font-mono',
                  ALIGN[column.align ?? 'left'],
                  column.hideBelow && HIDE_BELOW[column.hideBelow],
                  column.headerClassName,
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--line)]">
          {rows.map((row, index) => (
            <tr
              key={rowKey(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              onKeyDown={
                onRowClick
                  ? (event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onRowClick(row);
                      }
                    }
                  : undefined
              }
              tabIndex={onRowClick ? 0 : undefined}
              className={cn(
                'transition-colors duration-100',
                onRowClick && 'cursor-pointer hover:bg-hover focus-visible:bg-hover outline-none',
                density === 'compact' ? 'h-9' : 'h-11',
              )}
            >
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={cn(
                    'px-3 align-middle text-ink',
                    ALIGN[column.align ?? 'left'],
                    column.hideBelow && HIDE_BELOW[column.hideBelow],
                    column.className,
                  )}
                >
                  {column.render(row, index)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export interface TablePaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  labels: {
    showing: string;
    of: string;
    results: string;
    page: string;
    previous: string;
    next: string;
  };
}

export function TablePagination({ page, pageSize, total, onPageChange, labels }: TablePaginationProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);

  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-3 py-2">
      <p className="text-[11px] text-secondary tabular-nums">
        {labels.showing} <span className="text-ink font-medium">{first}</span>–<span className="text-ink font-medium">{last}</span>{' '}
        {labels.of} <span className="text-ink font-medium">{total}</span> {labels.results}
      </p>
      <div className="flex items-center gap-1">
        <IconButton
          label={labels.previous}
          size="sm"
          variant="secondary"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="size-3.5" />
        </IconButton>
        <span className="px-2 font-mono text-[11px] text-secondary tabular-nums">
          {page} / {pageCount}
        </span>
        <IconButton
          label={labels.next}
          size="sm"
          variant="secondary"
          disabled={page >= pageCount}
          onClick={() => onPageChange(page + 1)}
        >
          <ChevronRight className="size-3.5" />
        </IconButton>
      </div>
    </div>
  );
}
