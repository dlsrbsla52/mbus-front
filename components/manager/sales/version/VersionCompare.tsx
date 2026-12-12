'use client';

import { Fragment, useId, type ReactNode } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import type { Versioned } from '@/lib/api/sales-model';
import {
  changedCount,
  compareBaseText,
  versionRuleText,
  type CompareBase,
  type CompareRow,
  type SameDateNotice,
  type VersionKind,
} from '@/lib/sales/version-compare';

/** 알림 상자. 주의는 경고 토큰, 막힘은 위험 토큰, 안내는 파란 연한 배경이다. */
export function Notice({ tone, children }: { tone: 'info' | 'warning' | 'danger'; children: ReactNode }) {
  const style = {
    info: 'border-brand-blue/30 bg-brand-blue-soft text-brand-black',
    warning: 'border-warning/40 bg-warning-soft text-warning-strong',
    danger: 'border-danger/30 bg-danger-soft text-danger',
  }[tone];
  const Icon = tone === 'info' ? Info : AlertTriangle;
  return (
    <div role={tone === 'danger' ? 'alert' : undefined} className={`flex gap-2 rounded-md border px-3 py-2 text-sm ${style}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** 비교 기준 설명, 같은 시작일 안내, 바뀌는 값 수. */
export function CompareSummary({
  effectiveFrom,
  base,
  rows,
  sameDate,
}: {
  effectiveFrom: string;
  base: CompareBase<Versioned>;
  rows: CompareRow[];
  sameDate: SameDateNotice | null;
}) {
  const changed = changedCount(rows);
  return (
    <>
      <p className="text-sm text-brand-gray-600">{compareBaseText(base, effectiveFrom)}</p>
      {sameDate && <Notice tone={sameDate.blocking ? 'danger' : 'warning'}>{sameDate.message}</Notice>}
      {base.version && (
        <p className="text-sm text-brand-gray-700">
          {changed > 0 ? (
            <>
              바뀌는 값 <strong className="tabular-nums">{changed}개</strong>를 강조했습니다.
            </>
          ) : (
            '기준 판과 값이 모두 같습니다. 바꿀 값이 없으면 등록하지 않아도 됩니다.'
          )}
        </p>
      )}
    </>
  );
}

/** 기준 판과 새 판의 값 표. 바뀐 줄은 파란 연한 배경과 "바뀜"으로 표시한다(색만으로 알리지 않는다). */
export function CompareTable({ base, rows, caption }: { base: CompareBase<Versioned>; rows: CompareRow[]; caption: string }) {
  const groups = [...new Set(rows.map((row) => row.group))];
  return (
    <div className="overflow-x-auto rounded-lg border border-brand-gray-200">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{caption}. 바뀌는 값은 바뀜으로 표시합니다.</caption>
        <thead className="border-b border-brand-gray-200 bg-brand-gray-50 text-xs text-brand-gray-600">
          <tr>
            <th scope="col" className="px-3 py-2 text-left font-semibold">
              항목
            </th>
            <th scope="col" className="px-3 py-2 text-right font-semibold">
              {base.version ? `기준 판(${base.version.effectiveFrom}부터)` : '기준 판'}
            </th>
            <th scope="col" className="px-3 py-2 text-right font-semibold">
              새 판
            </th>
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => (
            <Fragment key={group}>
              {groups.length > 1 && (
                <tr className="border-b border-brand-gray-100 bg-white">
                  <th scope="colgroup" colSpan={3} className="px-3 pt-3 pb-1 text-left text-xs font-bold text-brand-gray-600">
                    {group}
                  </th>
                </tr>
              )}
              {rows
                .filter((row) => row.group === group)
                .map((row) => {
                  const highlight = row.changed && base.version != null;
                  return (
                    <tr
                      key={row.key}
                      className={`border-b border-brand-gray-100 last:border-b-0 ${highlight ? 'bg-brand-blue-soft' : ''}`}
                    >
                      <th scope="row" className="px-3 py-2 text-left font-normal text-brand-gray-700">
                        <span className="flex flex-wrap items-center gap-1.5">
                          {row.label}
                          {highlight && (
                            <span className="rounded-full bg-brand-blue px-1.5 py-0.5 text-[11px] font-semibold text-white">
                              바뀜
                            </span>
                          )}
                        </span>
                      </th>
                      <td className="px-3 py-2 text-right tabular-nums text-brand-gray-500">{row.before ?? '—'}</td>
                      <td className={`px-3 py-2 text-right tabular-nums text-brand-black ${highlight ? 'font-bold' : ''}`}>
                        {row.value}
                      </td>
                    </tr>
                  );
                })}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 확인 단계 제목. 단계가 바뀌면 `RegisterBody` 가 이 제목으로 포커스를 옮긴다. */
export function ConfirmHeading({ id, children = '등록 전 확인' }: { id: string; children?: ReactNode }) {
  return (
    <h3 id={id} tabIndex={-1} data-confirm-heading className="text-base font-bold text-brand-black focus:outline-none">
      {children}
    </h3>
  );
}

/**
 * 판 하나의 등록 전 확인. 새 판을 그 시작일에 적용되던 판(없으면 가장 최근 판)과 나란히 놓고 바뀌는 값만 강조한다.
 * 판 규칙(판매 조건: 시작 전 삭제 가능 / 요율 판: 고치거나 지울 수 없음, 같은 시작일 재등록은 나중 판)을 함께 알린다.
 * 줄과 기준은 `lib/sales/version-compare.ts` 가 만든다. 여러 판을 함께 등록하면 `CompareSummary`·`CompareTable` 을 영역마다 쓴다.
 */
export default function VersionCompare({
  kind,
  effectiveFrom,
  base,
  rows,
  sameDate,
  reason,
  children,
}: {
  kind: VersionKind;
  effectiveFrom: string;
  base: CompareBase<Versioned>;
  rows: CompareRow[];
  sameDate: SameDateNotice | null;
  /** 등록 사유. 사유 칸이 없는 판(판매 조건)은 넘기지 않는다. */
  reason?: string | null;
  /** 표 아래 더 보여 줄 것. */
  children?: ReactNode;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <ConfirmHeading id={headingId} />
        <p className="text-sm text-brand-gray-600">
          <span className="font-semibold tabular-nums text-brand-black">{effectiveFrom}</span>부터 적용할 판입니다.
        </p>
      </div>
      <CompareSummary effectiveFrom={effectiveFrom} base={base} rows={rows} sameDate={sameDate} />
      <CompareTable base={base} rows={rows} caption="기준 판과 새 판의 값 비교" />
      {children}
      {reason !== undefined && (
        <p className="text-sm text-brand-gray-600">
          <span className="font-semibold text-brand-black">변경 사유</span> {reason ?? '없음'}
        </p>
      )}
      <Notice tone="info">{versionRuleText(kind)}</Notice>
    </section>
  );
}
