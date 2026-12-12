'use client';

import type { ReactNode } from 'react';
import SkeletonBlock from '@/components/common/Skeleton';
import { formatFrom, type Versioned, type VersionStatus } from '@/lib/api/sales-model';
import { toTimelineEntries } from '@/lib/sales/timeline';
import VersionStatusBadge from './VersionStatusBadge';

interface VersionTimelineProps<T extends Versioned> {
  /** 목록 이름(화면 읽기 프로그램용). 예: "인센티브형 요율표 판". */
  label: string;
  versions: readonly T[];
  statuses: ReadonlyMap<string, VersionStatus>;
  /** 판의 값 요약. */
  renderSummary: (version: T) => ReactNode;
  /** 사유·등록일시 같은 보조 정보. */
  renderMeta?: (version: T) => ReactNode;
  /** 줄 오른쪽 동작(자세히 등). */
  renderActions?: (version: T) => ReactNode;
  loading?: boolean;
  empty: ReactNode;
}

const DOT_CLASS: Record<VersionStatus, string> = {
  CURRENT: 'border-success bg-success',
  SCHEDULED: 'border-warning bg-white',
  PAST: 'border-brand-gray-300 bg-brand-gray-100',
};

/**
 * 판 타임라인. 시작일이 늦은 판이 위이고(적용 예정 → 적용 중 → 지난 판), 적용 중인 판은 테두리와 배경으로 강조한다.
 * 같은 시작일의 앞 등록은 "정정됨"으로 흐리게 보인다. 상태는 배지의 한국어 라벨로도 알린다.
 */
export default function VersionTimeline<T extends Versioned>({
  label,
  versions,
  statuses,
  renderSummary,
  renderMeta,
  renderActions,
  loading,
  empty,
}: VersionTimelineProps<T>) {
  if (loading && versions.length === 0) {
    return (
      <div className="rounded-lg border border-brand-gray-200 bg-white p-5">
        <SkeletonBlock lines={4} label={`${label} 불러오는 중`} />
      </div>
    );
  }
  if (versions.length === 0) return <>{empty}</>;

  const entries = toTimelineEntries(versions, statuses);
  return (
    <ol aria-label={label} className="flex flex-col">
      {entries.map(({ version, status, corrected, revisionLabel }, index) => {
        const current = status === 'CURRENT' && !corrected;
        const last = index === entries.length - 1;
        return (
          <li key={version.id} className="relative flex gap-3 pb-3 last:pb-0">
            <div className="relative flex w-4 shrink-0 justify-center" aria-hidden="true">
              {!last && <span className="absolute top-5 bottom-[-0.75rem] w-px bg-brand-gray-200" />}
              <span
                className={`mt-4 h-3 w-3 rounded-full border-2 ${
                  corrected ? 'border-brand-gray-300 bg-white' : status ? DOT_CLASS[status] : 'border-brand-gray-300 bg-white'
                }`}
              />
            </div>
            <div
              className={`min-w-0 flex-1 rounded-lg border px-4 py-3 ${
                current ? 'border-success/40 bg-success-soft/30' : 'border-brand-gray-200 bg-white'
              } ${corrected ? 'opacity-70' : ''}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold tabular-nums text-brand-black">{formatFrom(version.effectiveFrom)}</span>
                  {revisionLabel && <span className="text-xs text-brand-gray-500">{revisionLabel}</span>}
                  <VersionStatusBadge status={status} corrected={corrected} />
                </div>
                {renderActions && <div className="flex items-center gap-1">{renderActions(version)}</div>}
              </div>
              <div className="mt-2">{renderSummary(version)}</div>
              {renderMeta && <div className="mt-2">{renderMeta(version)}</div>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
