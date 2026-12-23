'use client';

import type { ReactNode } from 'react';
import DataTable, { type DataTableColumn } from '@/components/common/DataTable';
import type { UploadStatus } from '@/hooks/manager/stop-grade/useChunkUpload';
import { formatCount } from '@/lib/api/sales-model';
import { FormError, errorText, primaryButton, secondaryButton } from '../sales/shared';

export interface CountItem {
  label: string;
  value: number;
  unit: string;
  /** 0이 아니면 이 색으로 강조한다. */
  tone?: 'success' | 'warning' | 'danger';
  hint?: string;
}

const COUNT_TONE: Record<NonNullable<CountItem['tone']>, string> = {
  success: 'border-success/30 bg-success-soft text-success-strong',
  warning: 'border-warning/40 bg-warning-soft text-warning-strong',
  danger: 'border-danger/30 bg-danger-soft text-danger',
};

/** 줄 수·정류장 수를 나란히 보여 주는 칸. 몇 줄이 들어가고 몇 줄이 빠지는지 한눈에 본다. */
export function CountList({ items }: { items: CountItem[] }) {
  return (
    <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {items.map(({ label, value, unit, tone, hint }) => (
        <div
          key={label}
          className={`rounded-md border px-3 py-2 ${
            tone && value > 0 ? COUNT_TONE[tone] : 'border-brand-gray-200 bg-white text-brand-black'
          }`}
        >
          <dt className="text-xs font-semibold">{label}</dt>
          <dd className="mt-0.5 text-lg font-bold tabular-nums">{formatCount(value, unit)}</dd>
          {hint && <dd className="text-xs">{hint}</dd>}
        </div>
      ))}
    </dl>
  );
}

/** 표 안의 정류장 이름. 좁은 화면에서 한 글자씩 줄이 바뀌지 않게 너비를 남긴다. */
export function StopName({ name }: { name: string | undefined }) {
  return <span className="block min-w-32">{name || '—'}</span>;
}

/** 접어 두는 목록. 서버가 200건까지만 주므로 전체 개수(`count`)와 다르면 알린다. */
export function RowsDetails<T>({
  title,
  count,
  unit,
  description,
  columns,
  rows,
  rowKey,
  defaultOpen = false,
}: {
  title: string;
  count: number;
  unit: string;
  description?: ReactNode;
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T, index: number) => string;
  defaultOpen?: boolean;
}) {
  if (count === 0) return null;
  return (
    <details open={defaultOpen} className="rounded-lg border border-brand-gray-200 bg-white">
      <summary className="cursor-pointer rounded-lg px-4 py-3 text-sm font-semibold text-brand-black hover:bg-brand-gray-50 focus:outline-none focus:ring-2 focus:ring-brand-blue">
        {title} <span className="tabular-nums">{formatCount(count, unit)}</span>
      </summary>
      <div className="flex flex-col gap-2 px-4 pb-4">
        {description && <div className="text-sm text-brand-gray-600">{description}</div>}
        {rows.length < count && (
          <p className="text-xs text-brand-gray-500">
            {formatCount(count, unit)} 가운데 앞의 {formatCount(rows.length, unit)}만 보여 줍니다.
          </p>
        )}
        <div className="max-h-96 overflow-y-auto">
          <DataTable columns={columns} rows={rows} rowKey={rowKey} />
        </div>
      </div>
    </details>
  );
}

/** 나눠 보내는 동안의 진행과, 멈췄을 때 이어서 보내는 버튼. 버튼은 받은 동작만 둔다. */
export function UploadProgress({
  status,
  label,
  busyLabel,
  unit,
  onResume,
  onReset,
}: {
  status: UploadStatus;
  /** 하는 일. "올리기", "넣기"처럼 적는다. */
  label: string;
  /** "올리는 중", "넣는 중"처럼 적는다. */
  busyLabel: string;
  unit: string;
  /** 멈춘 묶음부터 이어서 보낸다. 없으면 이어서 하기 버튼을 두지 않는다(판매분 넣기는 이어서 넣지 않는다). */
  onResume?: () => void;
  /** 진행을 지운다. 없으면 그만두기 버튼을 두지 않는다. */
  onReset?: () => void;
}) {
  const { phase, sentRows, totalRows, error } = status;
  if (phase === 'idle') return null;
  const count = `${formatCount(totalRows, unit)} 가운데 ${formatCount(sentRows, unit)} 완료`;
  return (
    <div className="flex flex-col gap-3 rounded-md border border-brand-gray-200 bg-white p-4">
      <p role="status" className="text-sm font-semibold tabular-nums text-brand-black">
        {phase === 'sending' ? `${busyLabel}… ${count}` : `${label}가 중간에 멈췄습니다. ${count}`}
      </p>
      <div
        role="progressbar"
        aria-label={`${label} 진행`}
        aria-valuemin={0}
        aria-valuemax={totalRows}
        aria-valuenow={sentRows}
        className="h-2 overflow-hidden rounded-full bg-brand-gray-200"
      >
        <div className="h-full bg-brand-blue" style={{ width: `${(sentRows / totalRows) * 100}%` }} />
      </div>
      {phase === 'stopped' && (
        <>
          <FormError message={errorText(error, onResume ? '서버에 보내지 못했습니다. 잠시 뒤 이어서 해 주세요.' : '서버에 보내지 못했습니다.')} />
          {(onResume || onReset) && (
            <div className="flex flex-wrap items-center gap-2">
              {onResume && (
                <button type="button" onClick={onResume} className={primaryButton}>
                  남은 {formatCount(totalRows - sentRows, unit)} 이어서 하기
                </button>
              )}
              {onReset && (
                <button type="button" onClick={onReset} className={secondaryButton}>
                  그만두기
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
