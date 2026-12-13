import {
  effectiveVersionOn,
  sortVersionsDesc,
  type SalesAgency,
  type SalesAgencyRate,
  type Versioned,
  type VersionStatus,
} from '../api/sales-model';

/** 같은 시작일에 나중 등록이 있어 적용되지 않는 판의 표시. */
export const CORRECTED_LABEL = '다시 등록됨';

/** 판 타임라인 한 줄. */
export interface TimelineEntry<T extends Versioned> {
  version: T;
  /** 기준일 상태. 상태를 정하지 못한 판은 `undefined`. */
  status: VersionStatus | undefined;
  /** 같은 시작일에 더 나중 등록(큰 `revision`)이 있어 적용되지 않는 판. 상태 대신 "정정됨"으로 보인다. */
  corrected: boolean;
  /** 같은 시작일 안 등록 순번(`2번째 등록`). 첫 등록이면 `null`. */
  revisionLabel: string | null;
}

/**
 * 판 목록을 타임라인 줄로 만든다. 시작일이 늦은 판이 위다(적용 예정 → 적용 중 → 지난 판).
 * 같은 시작일에 여러 번 등록했으면 가장 큰 `revision` 만 적용되므로 나머지는 `corrected` 다.
 */
export function toTimelineEntries<T extends Versioned>(
  versions: readonly T[],
  statuses: ReadonlyMap<string, VersionStatus>,
): TimelineEntry<T>[] {
  const latestRevision = new Map<string, number>();
  for (const version of versions) {
    const revision = version.revision ?? 1;
    latestRevision.set(version.effectiveFrom, Math.max(latestRevision.get(version.effectiveFrom) ?? 0, revision));
  }
  return sortVersionsDesc(versions).map((version) => {
    const revision = version.revision ?? 1;
    return {
      version,
      status: statuses.get(version.id),
      corrected: revision < (latestRevision.get(version.effectiveFrom) ?? revision),
      revisionLabel: revision > 1 ? `${revision}번째 등록` : null,
    };
  });
}

/** 기준일(`date`) 뒤에 시작하는 판(적용 예정). 같은 시작일이면 나중 등록만 남기고, 가까운 날부터 놓는다. */
export function upcomingVersions<T extends Versioned>(versions: readonly T[], date: string): T[] {
  const byDate = new Map<string, T>();
  for (const version of sortVersionsDesc(versions)) {
    if (version.effectiveFrom > date && !byDate.has(version.effectiveFrom)) byDate.set(version.effectiveFrom, version);
  }
  return [...byDate.values()].sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? -1 : a.effectiveFrom > b.effectiveFrom ? 1 : 0));
}

/** 적용 예정 판과 그 바로 앞 판. */
export interface UpcomingWithPrevious<T extends Versioned> {
  version: T;
  /** 이 판의 시작일 전날에 적용되던 판(같은 시작일이면 나중 등록). 없으면 `null`(첫 판). */
  previous: T | null;
}

/**
 * 기준일 뒤의 적용 예정 판마다 바로 앞 판을 붙인다. 등록 전 확인(그 시작일에 적용되던 판과 비교)과 같은 기준이라,
 * 개요의 "바뀌는 값"이 드로어와 같은 숫자가 된다. 첫 예정 판의 앞 판은 기준일에 적용 중인 판이다.
 */
export function upcomingWithPrevious<T extends Versioned>(versions: readonly T[], date: string): UpcomingWithPrevious<T>[] {
  return upcomingVersions(versions, date).map((version) => ({
    version,
    previous: effectiveVersionOn(
      versions.filter((candidate) => candidate.effectiveFrom < version.effectiveFrom),
      version.effectiveFrom,
    ),
  }));
}

// ─── 대행사 요율 현황 ─────────────────────────────────────────────────────────

/** 대행사 하나의 기준일 요율. */
export interface AgencyRateStatus {
  agency: SalesAgency;
  /** 기준일에 적용되는 요율 판. 없으면 `null`(그 대행사 판매분은 정산 보류). */
  current: SalesAgencyRate | null;
  /** 기준일 뒤 가장 가까운 적용 예정 판. 없으면 `null`. */
  next: SalesAgencyRate | null;
  /** `next` 의 바로 앞 판(= 기준일에 적용되는 판). 비교 표시에 쓴다. 없으면 `null`. */
  nextPrevious: SalesAgencyRate | null;
}

/** 대행사별 기준일 요율. 거래 중인 대행사가 위, 같은 상태면 이름순이다. 요율을 아직 못 읽은 대행사는 판이 없는 것으로 본다. */
export function agencyRateStatuses(
  agencies: readonly SalesAgency[],
  ratesByAgency: ReadonlyMap<string, readonly SalesAgencyRate[]>,
  date: string,
): AgencyRateStatus[] {
  return [...agencies]
    .sort((a, b) => (a.status === b.status ? a.name.localeCompare(b.name, 'ko') : a.status === 'ACTIVE' ? -1 : 1))
    .map((agency) => {
      const rates = ratesByAgency.get(agency.id) ?? [];
      const [first] = upcomingWithPrevious(rates, date);
      return {
        agency,
        current: effectiveVersionOn(rates, date),
        next: first?.version ?? null,
        nextPrevious: first?.previous ?? null,
      };
    });
}

/** 대행사 요율 현황 요약. 요율이 없어 문제가 되는 것은 거래 중인 대행사뿐이다. */
export interface AgencyRateSummary {
  activeCount: number;
  activeWithRateCount: number;
  /** 거래 중인데 기준일 요율이 없는 대행사. */
  activeWithoutRate: AgencyRateStatus[];
  /** 기준일 뒤에 새 요율이 예정된 대행사. */
  upcoming: AgencyRateStatus[];
}

export function summarizeAgencyRates(statuses: readonly AgencyRateStatus[]): AgencyRateSummary {
  const active = statuses.filter((status) => status.agency.status === 'ACTIVE');
  return {
    activeCount: active.length,
    activeWithRateCount: active.filter((status) => status.current).length,
    activeWithoutRate: active.filter((status) => !status.current),
    upcoming: statuses.filter((status) => status.next),
  };
}
