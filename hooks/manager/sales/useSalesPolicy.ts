'use client';

import useSWR from 'swr';
import { useMemo } from 'react';
import { AdminCommissionRateService } from '@/lib/api/admin/commission-rate';
import { AdminPartnerAccountService } from '@/lib/api/admin/partner-account';
import { AdminPricingPolicyService } from '@/lib/api/admin/pricing-policy';
import { AdminSalesAgencyService, AdminSellerService, AdminSellerTypeService } from '@/lib/api/admin/sales';
import { AdminSalesZoneService } from '@/lib/api/admin/zone';
import { isValidLocalDate, kstToday } from '@/lib/api/date-serializer';
import {
  SELLER_TYPES,
  effectiveVersionOn,
  groupVersionListViews,
  periodStatuses,
  toEffectiveSalesPolicy,
  type SalesAgencyRate,
  type SellerListParams,
} from '@/lib/api/sales-model';
import { salesKeys } from '@/lib/sales/keys';
import { agencyRateStatuses, summarizeAgencyRates } from '@/lib/sales/timeline';
import { useVersionList } from './useVersionList';

/*
 * 판매 정책 관리 화면이 읽는 데이터. 키는 `lib/sales/keys.ts` 의 `salesKeys` 로만 만들고, 저장 뒤 갱신은
 * `useRevalidateSales` 로 한다. 조합 훅(`useEffectivePolicy`, `useAgencyDetail`)은 기본 키를 조합해 같은 캐시를 쓴다.
 */

const listPricingPolicies = () => AdminPricingPolicyService.list();
const listAgencies = () => AdminSalesAgencyService.list();
const listRateTables = () => AdminCommissionRateService.listTables();
const listPremiumDistricts = () => AdminCommissionRateService.listPremiumDistricts();

// ─── 판 목록 ──────────────────────────────────────────────────────────────────

/** 판매 조건 판 목록. 상태는 서버 `state` 를 먼저 쓴다. */
export const usePricingPolicyVersions = () => useVersionList(salesKeys.pricingPolicies(), listPricingPolicies);

/** 할증 자치구 판 목록. */
export const usePremiumDistrictVersions = () => useVersionList(salesKeys.premiumDistricts(), listPremiumDistricts);

/** 대행사 하나의 요율 판 목록. `agencyId` 가 없으면 읽지 않는다. */
export const useAgencyRateVersions = (agencyId: string | null) =>
  useVersionList(agencyId ? salesKeys.agencyRates(agencyId) : null, ([, , id]) =>
    AdminCommissionRateService.listAgencyRates(id),
  );

/** 관리자 회원 하나의 판매자 유형 기간. 상태는 기간(시작·종료일)으로 정한다. `memberId` 가 없으면 읽지 않는다. */
export const useSellerTypePeriods = (memberId: string | null) =>
  useVersionList(
    memberId ? salesKeys.sellerTypePeriods(memberId) : null,
    ([, , id]) => AdminSellerTypeService.list(id),
    periodStatuses,
  );

/** 두 유형의 요율표. 한 번에 읽어 유형별 판 목록(`byType`)으로 나누고 상태도 유형 안에서 정한다. */
export function useRateTableVersions() {
  const { data, error, isLoading, mutate } = useSWR(salesKeys.rateTables(), listRateTables);
  const today = kstToday();
  const byType = useMemo(
    () => groupVersionListViews(data ?? [], SELLER_TYPES, (table) => table.sellerType, today),
    [data, today],
  );
  return { data, error, isLoading, mutate, today, byType };
}

// ─── 대행사·판매자 ────────────────────────────────────────────────────────────

/** 대행사 목록(거래 중지 포함). 정렬은 화면이 정한다. */
export const useSalesAgencies = () => useSWR(salesKeys.agencies(), listAgencies);

/** 대행사 하나의 로그인 계정 목록. */
export const useAgencyAccounts = (agencyId: string) =>
  useSWR(salesKeys.agencyAccounts(agencyId), ([, , id]) => AdminPartnerAccountService.list(id));

/** 조회 날짜(YYYY-MM-DD)의 판매 구역 목록. 날짜가 올바르지 않으면 읽지 않는다. */
export const useSalesZones = (date: string) =>
  useSWR(isValidLocalDate(date) ? salesKeys.zones(date) : null, ([, , day]) => AdminSalesZoneService.list(day));

/**
 * 판매자 목록(기준일 유형·다음 기간·취소할 수 있는 기간). 조건이 모두 키에 들어가고, 기간 등록·취소(`SELLER_TYPE`) 뒤에는
 * 모든 조건의 목록을 다시 부른다. 페이지를 넘기는 동안 앞 페이지를 그대로 보여 준다(`keepPreviousData`).
 */
export const useSellers = (params: SellerListParams) =>
  useSWR(salesKeys.sellers(params), () => AdminSellerService.list(params), { keepPreviousData: true });

// ─── 조합 ────────────────────────────────────────────────────────────────────

/**
 * 기준일(YYYY-MM-DD)에 적용되는 판매 정책 전체: 판매 조건 판(목록에서 고름) + 두 유형의 요율표 + 할증 자치구 판.
 * 두 부분(`pricing`, `commission`)은 따로 읽혀 화면이 영역마다 불러오는 중·오류를 보여 줄 수 있고, 둘 다 읽으면 `data` 가 생긴다.
 * 판매 조건은 마스터 관리자만 볼 수 있으므로 `pricing: false` 면 읽지 않는다. 날짜가 올바르지 않으면 아무것도 읽지 않는다.
 */
export function useEffectivePolicy(date: string, options: { pricing?: boolean } = {}) {
  const includePricing = options.pricing ?? true;
  const valid = isValidLocalDate(date);
  const policies = useSWR(valid && includePricing ? salesKeys.pricingPolicies() : null, listPricingPolicies);
  const commission = useSWR(valid ? salesKeys.effectiveCommission(date) : null, ([, , day]) =>
    AdminCommissionRateService.effective(day),
  );
  const pricingPolicy = useMemo(
    () => (policies.data ? effectiveVersionOn(policies.data, date) : undefined),
    [policies.data, date],
  );
  const data = useMemo(
    () => (policies.data && commission.data ? toEffectiveSalesPolicy(policies.data, commission.data) : undefined),
    [policies.data, commission.data],
  );
  return {
    date,
    valid,
    data,
    pricing: {
      enabled: includePricing,
      /** 기준일 판매 조건 판. 판이 없으면 `null`, 아직 못 읽었으면 `undefined`. */
      policy: pricingPolicy,
      /** 판매 조건 판 전체(적용 예정 판을 고를 때 쓴다). */
      versions: policies.data,
      error: policies.error,
      isLoading: policies.isLoading,
      mutate: policies.mutate,
    },
    commission: {
      data: commission.data,
      error: commission.error,
      isLoading: commission.isLoading,
      mutate: commission.mutate,
    },
    error: policies.error ?? commission.error,
    isLoading: policies.isLoading || commission.isLoading,
    mutate: () => Promise.all([policies.mutate(), commission.mutate()]),
  };
}

const NO_RATES: ReadonlyMap<string, SalesAgencyRate[]> = new Map();

const listRatesOf = async (joinedIds: string): Promise<Map<string, SalesAgencyRate[]>> => {
  const ids = joinedIds ? joinedIds.split(',') : [];
  const entries = await Promise.all(
    ids.map(async (id) => [id, await AdminCommissionRateService.listAgencyRates(id)] as const),
  );
  return new Map(entries);
};

/**
 * 대행사마다 기준일 요율과 다음 요율(대행사 목록의 현재 요율 칸, 개요의 대행사 요율 현황).
 * 대행사 목록을 읽은 뒤 대행사 요율을 한꺼번에 읽는다. 요율 등록 뒤에는 `AGENCY_RATE` 변경이 이 묶음도 다시 부른다.
 */
export function useAgencyRateStatuses(date: string) {
  const agencies = useSalesAgencies();
  const ids = useMemo(() => (agencies.data ?? []).map((agency) => agency.id), [agencies.data]);
  const rates = useSWR(agencies.data ? salesKeys.agencyRateBatch(ids) : null, ([, , joined]) => listRatesOf(joined));
  const statuses = useMemo(
    () => (agencies.data ? agencyRateStatuses(agencies.data, rates.data ?? NO_RATES, date) : []),
    [agencies.data, rates.data, date],
  );
  const summary = useMemo(() => summarizeAgencyRates(statuses), [statuses]);
  return {
    agencies,
    /** 대행사별 기준일 요율. 요율을 읽기 전이면 모두 요율이 없는 것으로 보이므로 `ratesLoaded` 를 함께 본다. */
    statuses,
    summary,
    ratesLoaded: rates.data != null,
    ratesError: rates.error,
    ratesLoading: rates.isLoading,
    error: agencies.error ?? rates.error,
    isLoading: agencies.isLoading || rates.isLoading,
    mutate: () => Promise.all([agencies.mutate(), rates.mutate()]),
  };
}

/**
 * 대행사 하나의 정보와 요율 판(현재 요율·이력). `agencyId` 가 없으면 읽지 않는다.
 * 요율 등록 뒤 `useRevalidateSales()({ type: 'AGENCY_RATE', agencyId })` 로 둘 다 새로 읽힌다.
 */
export function useAgencyDetail(agencyId: string | null) {
  const agency = useSWR(agencyId ? salesKeys.agency(agencyId) : null, ([, , id]) => AdminSalesAgencyService.detail(id));
  const rates = useAgencyRateVersions(agencyId);
  return {
    agency: agency.data,
    rates,
    /** 오늘 적용 중인 요율 판. 없으면 `null`. */
    currentRate: rates.current,
    error: agency.error ?? rates.error,
    isLoading: agency.isLoading || rates.isLoading,
    mutate: () => Promise.all([agency.mutate(), rates.mutate()]),
  };
}
