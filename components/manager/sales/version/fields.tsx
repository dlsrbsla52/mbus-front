'use client';

import { useId, type ReactNode } from 'react';
import { Plus, X } from 'lucide-react';
import FormField, { TextInput } from '@/components/common/FormField';
import type { LatestSellerTypePeriod } from '@/lib/sales/validation';
import {
  REASON_MAX_LENGTH,
  earliestEffectiveFrom,
  effectiveFromHint,
  sellerTypeEarliest,
  type EffectiveFromKind,
} from '@/lib/sales/validation';
import { formatDateTime } from '../shared';

/** 표·요약의 숫자 칸. 오른쪽 정렬, 자릿수 맞춤(고정폭 글꼴은 쓰지 않는다). */
export const NUMBER_CELL = 'text-right tabular-nums';

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'>;

/** 단위가 붙는 숫자 칸(원·%·개월·일·회·개). 입력은 문자열로 받고 오른쪽 정렬한다. */
export function NumberField({
  id,
  label,
  unit,
  error,
  hint,
  required = true,
  decimal = false,
  ...rest
}: InputProps & {
  id: string;
  label: string;
  unit: string;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  /** 소수(비율)를 받는 칸. */
  decimal?: boolean;
}) {
  return (
    <FormField label={label} htmlFor={id} required={required} error={error} hint={hint}>
      <div className="flex items-center gap-2">
        <TextInput
          id={id}
          inputMode={decimal ? 'decimal' : 'numeric'}
          autoComplete="off"
          className="text-right tabular-nums"
          invalid={!!error}
          {...rest}
        />
        <span className="w-8 shrink-0 text-xs text-brand-gray-500">{unit}</span>
      </div>
    </FormField>
  );
}

/**
 * 적용 시작일 칸. 하한(`min`)과 안내 문구는 `lib/sales/validation.ts` 가 종류별로 정한다.
 * 판매자 유형은 마지막 기간(`latest`)을 넘긴다.
 */
export function EffectiveFromField({
  id,
  kind,
  today,
  latest = null,
  error,
  ...rest
}: InputProps & {
  id: string;
  kind: EffectiveFromKind;
  today: string;
  latest?: LatestSellerTypePeriod;
  error?: string;
}) {
  const min = kind === 'SELLER_TYPE' ? sellerTypeEarliest(today, latest) : earliestEffectiveFrom(kind, today);
  return (
    <FormField label="적용 시작일" htmlFor={id} required error={error} hint={effectiveFromHint(kind, today, latest)}>
      <TextInput id={id} type="date" min={min} max="9999-12-31" className="tabular-nums" invalid={!!error} {...rest} />
    </FormField>
  );
}

/** 등록 사유 칸(선택). */
export function ReasonField({ id, error, label = '변경 사유', ...rest }: InputProps & { id: string; error?: string; label?: string }) {
  return (
    <FormField label={label} htmlFor={id} error={error} hint={`선택. ${REASON_MAX_LENGTH}자까지 남길 수 있습니다.`}>
      <TextInput id={id} maxLength={REASON_MAX_LENGTH} autoComplete="off" invalid={!!error} {...rest} />
    </FormField>
  );
}

/**
 * 편집 표 안의 작은 입력 칸. 오류 문구는 칸 아래에 달고 `aria-describedby` 로 잇는다.
 * 정렬은 `align` 으로 정한다(className 으로 덮으면 Tailwind v4 에서 기본 정렬이 이길 수 있다).
 */
export function CellInput({
  error,
  align = 'right',
  ...rest
}: InputProps & { error?: string; align?: 'left' | 'right' }) {
  const errorId = useId();
  return (
    <div className="flex flex-col gap-1">
      <input
        {...rest}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={`w-full rounded-md border bg-white px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue ${
          align === 'right' ? 'text-right tabular-nums' : 'text-left'
        } ${error ? 'border-danger' : 'border-brand-gray-200'}`}
      />
      {error && (
        <p id={errorId} className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** 편집 표 안의 작은 선택 칸. 오류 문구는 칸 아래에 달고 `aria-describedby` 로 잇는다. */
export function CellSelect({
  error,
  children,
  ...rest
}: React.ComponentProps<'select'> & { error?: string }) {
  const errorId = useId();
  return (
    <div className="flex flex-col gap-1">
      <select
        {...rest}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={`w-full rounded-md border bg-white px-2 py-1.5 text-sm text-brand-black focus:outline-none focus:ring-2 focus:ring-brand-blue disabled:bg-brand-gray-50 disabled:text-brand-gray-500 ${
          error ? 'border-danger' : 'border-brand-gray-200'
        }`}
      >
        {children}
      </select>
      {error && (
        <p id={errorId} className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export interface EditableColumn {
  header: string;
  align?: 'left' | 'right';
}

/**
 * 행을 더하고 지우는 편집 표(할인 구간, 할증 자치구). `fieldset`·`legend` 로 묶고, 표 전체 오류는 `aria-describedby` 로
 * 묶음에 잇는다. 행 삭제 버튼은 몇 번째 행인지 읽힌다.
 */
export function EditableTable({
  legend,
  description,
  required,
  columns,
  rowKeys,
  rowLabel,
  renderRow,
  onAdd,
  onRemove,
  minRows = 0,
  maxRows,
  addLabel,
  error,
}: {
  legend: string;
  description?: ReactNode;
  required?: boolean;
  columns: EditableColumn[];
  /** 행마다 다른 key(react-hook-form `useFieldArray` 의 `fields[i].id`). 행 수도 이것으로 정한다. */
  rowKeys: readonly string[];
  /** 행 이름(삭제 버튼 이름에 쓴다). 예: `1번째 구간`. */
  rowLabel: (index: number) => string;
  /** 행의 칸들. `columns` 순서와 같다. */
  renderRow: (index: number) => ReactNode[];
  onAdd: () => void;
  onRemove: (index: number) => void;
  minRows?: number;
  maxRows?: number;
  addLabel: string;
  error?: string;
}) {
  const rowCount = rowKeys.length;
  const descriptionId = useId();
  const errorId = useId();
  const describedBy = [description ? descriptionId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
  return (
    <fieldset aria-describedby={describedBy} className="min-w-0">
      <legend className="text-sm font-semibold text-brand-black">
        {legend}
        {required && (
          <span className="ml-1 text-danger" aria-hidden="true">
            *
          </span>
        )}
      </legend>
      {description && (
        <p id={descriptionId} className="mt-0.5 text-xs text-brand-gray-500">
          {description}
        </p>
      )}
      {/* 칸 너비를 표 폭에 맞춰 고정한다. 좁은 화면에서 선택 칸이 긴 선택지 때문에 드로어 밖으로 넓어지지 않게. */}
      <table className="mt-2 w-full table-fixed text-sm">
        <thead>
          <tr className="text-xs text-brand-gray-500">
            {columns.map((column) => (
              <th
                key={column.header}
                scope="col"
                className={`pb-1 pr-2 font-semibold ${column.align === 'right' ? 'text-right' : 'text-left'}`}
              >
                {column.header}
              </th>
            ))}
            <th scope="col" className="w-10 pb-1">
              <span className="sr-only">삭제</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rowKeys.map((rowKey, index) => (
            <EditableRow
              key={rowKey}
              cells={renderRow(index)}
              label={rowLabel(index)}
              canRemove={rowCount > minRows}
              onRemove={() => onRemove(index)}
            />
          ))}
        </tbody>
      </table>
      {error && (
        <p id={errorId} className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={onAdd}
        disabled={maxRows != null && rowCount >= maxRows}
        className="mt-2 inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1 py-0.5 text-xs font-semibold text-brand-blue hover:underline focus:outline-none focus:ring-2 focus:ring-brand-blue disabled:opacity-40"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        {addLabel}
      </button>
    </fieldset>
  );
}

function EditableRow({
  cells,
  label,
  canRemove,
  onRemove,
}: {
  cells: ReactNode[];
  label: string;
  canRemove: boolean;
  onRemove: () => void;
}) {
  return (
    <tr className="align-top">
      {cells.map((cell, index) => (
        <td key={index} className="py-1 pr-2">
          {cell}
        </td>
      ))}
      <td className="py-1 text-right">
        <button
          type="button"
          onClick={onRemove}
          disabled={!canRemove}
          aria-label={`${label} 삭제`}
          className="rounded-md p-1.5 text-brand-gray-500 hover:bg-brand-gray-100 hover:text-danger focus:outline-none focus:ring-2 focus:ring-brand-blue disabled:opacity-30"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </td>
    </tr>
  );
}

/** 판의 등록 사유와 등록일시. */
export function ReasonMeta({ reason, createdAt }: { reason: string | null; createdAt: string | null }) {
  return (
    <p className="text-xs text-brand-gray-500">
      {reason ? <span className="text-brand-gray-700">{reason}</span> : '사유 없음'}
      <span aria-hidden="true"> · </span>
      <span className="tabular-nums">{formatDateTime(createdAt)} 등록</span>
    </p>
  );
}

/** 이름-값 목록 한 줄. 숫자 값은 오른쪽 정렬한다. */
export function FigureRow({ label, children, numeric = true }: { label: string; children: ReactNode; numeric?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <dt className="text-xs text-brand-gray-500">{label}</dt>
      <dd className={`text-sm text-brand-black ${numeric ? NUMBER_CELL : 'text-right'}`}>{children}</dd>
    </div>
  );
}
