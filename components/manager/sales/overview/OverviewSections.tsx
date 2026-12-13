'use client';

import Link from 'next/link';
import {
  COMMISSION_RATE_NAV,
  SALES_AGENCY_NAV,
  SALES_PRICING_NAV,
  salesAgencyHref,
  salesRegisterHref,
} from '@/constants/navigation';
import {
  SELLER_TYPES,
  SELLER_TYPE_LABEL,
  formatCount,
  formatFrom,
  formatRate,
  type CommissionRateTable,
  type EffectiveCommissionPolicy,
  type PremiumDistrictVersion,
  type PricingPolicy,
  type VersionListView,
} from '@/lib/api/sales-model';
import { upcomingWithPrevious, type AgencyRateStatus, type AgencyRateSummary } from '@/lib/sales/timeline';
import {
  changedCount,
  compareRows,
  districtChanges,
  pricingPolicyFields,
  rateTableFields,
} from '@/lib/sales/version-compare';
import DistrictChips from '../commission/DistrictChips';
import { RateTableFacts } from '../commission/RateTableSection';
import { PricingPolicyFacts } from '../pricing/PricingPolicyFacts';
import { Notice } from '../version/VersionCompare';
import { AreaState, ManageLink, OverviewCard, RegisterLink, UpcomingList, changesText } from './OverviewParts';

// ─── 판매 조건 ───────────────────────────────────────────────────────────────

export function PricingOverview({
  date,
  policy,
  versions,
  error,
  onRetry,
}: {
  date: string;
  /** 기준일 판. 판이 없으면 `null`, 아직 못 읽었으면 `undefined`. */
  policy: PricingPolicy | null | undefined;
  versions: readonly PricingPolicy[] | undefined;
  error: unknown;
  onRetry: () => void;
}) {
  const upcoming = upcomingWithPrevious(versions ?? [], date);
  return (
    <OverviewCard
      id="overview-pricing"
      title="할인·계약 조건"
      description="새 계약은 체결일에 적용되는 조건으로 금액을 정합니다."
      wide
      links={
        <>
          <RegisterLink href={salesRegisterHref('pricing')}>변경 등록</RegisterLink>
          <ManageLink href={SALES_PRICING_NAV.href}>할인·계약 조건 관리</ManageLink>
        </>
      }
    >
      <AreaState label="할인·계약 조건" loading={policy === undefined} error={error && !versions ? error : null} onRetry={onRetry}>
        {policy ? (
          <>
            <p className="text-sm text-brand-gray-600">
              <span className="font-semibold tabular-nums text-brand-black">{policy.effectiveFrom}</span>부터 적용 중
            </p>
            <PricingPolicyFacts policy={policy} />
          </>
        ) : (
          <Notice tone="warning">조회 날짜에 적용되는 할인·계약 조건이 없습니다. 조건이 없으면 이 날 계약의 금액을 계산할 수 없습니다.</Notice>
        )}
        <UpcomingList
          items={upcoming.map(({ version, previous }) => ({
            key: version.id,
            date: version.effectiveFrom,
            text: previous
              ? changesText(changedCount(compareRows(pricingPolicyFields(previous), pricingPolicyFields(version))))
              : '최초 등록',
          }))}
        />
      </AreaState>
    </OverviewCard>
  );
}

// ─── 요율표 ──────────────────────────────────────────────────────────────────

export function RateTableOverview({
  date,
  commission,
  commissionError,
  commissionLoading,
  byType,
  canEdit,
  onRetry,
}: {
  date: string;
  commission: EffectiveCommissionPolicy | undefined;
  commissionError: unknown;
  commissionLoading: boolean;
  byType: Record<'SALARIED' | 'INCENTIVE', VersionListView<CommissionRateTable>>;
  canEdit: boolean;
  onRetry: () => void;
}) {
  return (
    <OverviewCard
      id="overview-rate-tables"
      title="영업사원 유형별 수수료율표"
      description="직원 판매분 수수료에 씁니다. 수수료율표가 없는 유형은 수수료 정산이 보류됩니다."
      wide
      links={
        <>
          {canEdit &&
            SELLER_TYPES.map((type) => (
              <RegisterLink key={type} href={salesRegisterHref(type === 'SALARIED' ? 'salaried' : 'incentive')}>
                {SELLER_TYPE_LABEL[type]} 변경
              </RegisterLink>
            ))}
          <ManageLink href={COMMISSION_RATE_NAV.href}>수수료율 관리</ManageLink>
        </>
      }
    >
      <AreaState
        loading={commissionLoading || !commission}
        error={commissionError && !commission ? commissionError : null}
        label="수수료율표"
        onRetry={onRetry}
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {SELLER_TYPES.map((type) => {
            const table = commission?.rateTables[type] ?? null;
            const upcoming = upcomingWithPrevious(byType[type].versions, date);
            return (
              <div key={type} className="flex min-w-0 flex-col gap-3">
                <h3 className="text-sm font-bold text-brand-black">
                  {SELLER_TYPE_LABEL[type]}
                  {table && (
                    <span className="ml-2 text-xs font-normal tabular-nums text-brand-gray-500">{formatFrom(table.effectiveFrom)}</span>
                  )}
                </h3>
                {table ? (
                  <RateTableFacts table={table} />
                ) : (
                  <Notice tone="warning">조회 날짜에 적용되는 수수료율표가 없어 이 유형 직원의 수수료 정산이 보류됩니다.</Notice>
                )}
                <UpcomingList
                  items={upcoming.map(({ version, previous }) => ({
                    key: version.id,
                    date: version.effectiveFrom,
                    text: previous
                      ? changesText(changedCount(compareRows(rateTableFields(previous), rateTableFields(version))))
                      : '최초 등록',
                  }))}
                />
              </div>
            );
          })}
        </div>
      </AreaState>
    </OverviewCard>
  );
}

// ─── 할증 자치구 ──────────────────────────────────────────────────────────────

export function PremiumDistrictOverview({
  date,
  commission,
  commissionError,
  commissionLoading,
  view,
  canEdit,
  onRetry,
}: {
  date: string;
  commission: EffectiveCommissionPolicy | undefined;
  commissionError: unknown;
  commissionLoading: boolean;
  view: VersionListView<PremiumDistrictVersion>;
  canEdit: boolean;
  onRetry: () => void;
}) {
  const current = commission?.premiumDistricts ?? null;
  const upcoming = upcomingWithPrevious(view.versions, date);
  return (
    <OverviewCard
      id="overview-premium-districts"
      title="우대 지역"
      description="수수료율표의 우대 지역 수수료율을 쓰는 지역입니다."
      links={
        <>
          {canEdit && <RegisterLink href={salesRegisterHref('premium-district')}>변경</RegisterLink>}
          <ManageLink href={COMMISSION_RATE_NAV.href}>관리</ManageLink>
        </>
      }
    >
      <AreaState
        loading={commissionLoading || !commission}
        error={commissionError && !commission ? commissionError : null}
        label="우대 지역"
        onRetry={onRetry}
      >
        {current ? (
          <>
            <p className="text-sm text-brand-gray-600">
              <span className="font-semibold tabular-nums text-brand-black">{current.effectiveFrom}</span>부터{' '}
              <span className="tabular-nums">{formatCount(current.districts.length, '곳')}</span>
            </p>
            <DistrictChips districts={current.districts} emptyText="우대 지역 없음(모든 정류장 기본 수수료율)" />
          </>
        ) : (
          <Notice tone="info">조회 날짜에 적용되는 우대 지역이 없어 모든 정류장에 기본 수수료율을 씁니다.</Notice>
        )}
        <UpcomingList
          items={upcoming.map(({ version, previous }) => {
            const { added, removed } = districtChanges(previous?.districts ?? null, version.districts);
            return {
              key: version.id,
              date: version.effectiveFrom,
              text: added.length + removed.length === 0 ? '변경 없음' : `추가되는 지역 ${added.length} · 제외되는 지역 ${removed.length}`,
            };
          })}
        />
      </AreaState>
    </OverviewCard>
  );
}

// ─── 대행사 요율 ──────────────────────────────────────────────────────────────

export function AgencyRateOverview({
  summary,
  statuses,
  loading,
  error,
  onRetry,
}: {
  summary: AgencyRateSummary;
  statuses: readonly AgencyRateStatus[];
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  return (
    <OverviewCard
      id="overview-agency-rates"
      title="대행사 수수료율"
      description="대행사 판매분에는 대행사마다 고정 수수료율 하나를 씁니다."
      links={<ManageLink href={SALES_AGENCY_NAV.href}>대행사 관리</ManageLink>}
    >
      <AreaState label="대행사 수수료율" loading={loading} error={error} onRetry={onRetry}>
        <dl className="grid grid-cols-2 gap-3">
          <div className="rounded-md bg-brand-gray-50 px-3 py-2">
            <dt className="text-xs text-brand-gray-500">수수료율 등록 대행사</dt>
            <dd className="text-2xl font-black tabular-nums text-brand-black">
              {summary.activeWithRateCount}
              <span className="ml-1 text-sm font-normal text-brand-gray-500">/ {summary.activeCount}곳</span>
            </dd>
          </div>
          <div className="rounded-md bg-brand-gray-50 px-3 py-2">
            <dt className="text-xs text-brand-gray-500">수수료율 미등록 대행사</dt>
            <dd
              className={`text-2xl font-black tabular-nums ${summary.activeWithoutRate.length ? 'text-warning-strong' : 'text-brand-black'}`}
            >
              {summary.activeWithoutRate.length}
              <span className="ml-1 text-sm font-normal text-brand-gray-500">곳</span>
            </dd>
          </div>
        </dl>
        {statuses.length === 0 ? (
          <p className="text-sm text-brand-gray-500">등록된 대행사가 없습니다.</p>
        ) : summary.activeWithoutRate.length > 0 ? (
          <div>
            <h3 className="text-xs font-semibold text-brand-gray-600">수수료율 미등록 대행사(판매분 정산 보류)</h3>
            <ul className="mt-1 flex flex-wrap gap-1.5">
              {summary.activeWithoutRate.map(({ agency }) => (
                <li key={agency.id}>
                  <Link
                    href={salesAgencyHref(agency.id)}
                    className="inline-flex rounded-full border border-warning/40 bg-warning-soft px-2.5 py-0.5 text-xs font-semibold text-warning-strong hover:underline"
                  >
                    {agency.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-sm text-brand-gray-600">거래 중인 대행사 모두 조회 날짜에 적용되는 수수료율이 있습니다.</p>
        )}
        <UpcomingList
          items={[...summary.upcoming]
            .sort((a, b) => ((a.next?.effectiveFrom ?? '') < (b.next?.effectiveFrom ?? '') ? -1 : 1))
            .map(({ agency, next, nextPrevious }) => ({
              key: agency.id,
              date: next?.effectiveFrom ?? '',
              text: (
                <>
                  <Link href={salesAgencyHref(agency.id)} className="font-semibold text-brand-blue hover:underline">
                    {agency.name}
                  </Link>{' '}
                  <span className="tabular-nums">
                    {nextPrevious ? `${formatRate(nextPrevious.rate)} → ${formatRate(next?.rate)}` : `최초 등록 ${formatRate(next?.rate)}`}
                  </span>
                </>
              ),
            }))}
        />
      </AreaState>
    </OverviewCard>
  );
}
