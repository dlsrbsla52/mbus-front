import type { RegionLevel } from '../api/region-model';
import type { SellerListParams } from '../api/sales-model';

/**
 * 판매 정책 관리 화면의 SWR 키와, 등록·수정·삭제 뒤 함께 다시 불러올 키.
 *
 * 키는 모두 `[SALES_KEY_ROOT, 종류, ...인자]` 배열이다. 같은 데이터를 읽는 화면과 훅은 이 팩토리로 키를 만들어
 * 캐시를 함께 쓴다. 조합 훅(기준일 적용 값, 대행사 상세)은 자기 키를 따로 두지 않고 아래 기본 키를 조합하므로,
 * 변경을 알리면({@link salesRevalidationTargets}) 조합 화면도 함께 새로 읽힌다.
 *
 * 관리자 페이지마다 `ProtectedShell` 이 캐시를 새로 만들므로 캐시는 한 페이지 안에서만 공유된다.
 * 다른 페이지로 옮기면 처음부터 다시 읽는다.
 */

export const SALES_KEY_ROOT = 'admin-sales';

export const salesKeys = {
  /** 판매 조건 판 전체. */
  pricingPolicies: () => [SALES_KEY_ROOT, 'pricing-policies'] as const,
  /** 대행사 목록(거래 중지 포함). */
  agencies: () => [SALES_KEY_ROOT, 'agencies'] as const,
  /** 대행사 하나. */
  agency: (agencyId: string) => [SALES_KEY_ROOT, 'agency', agencyId] as const,
  /** 대행사 하나의 요율 판. */
  agencyRates: (agencyId: string) => [SALES_KEY_ROOT, 'agency-rates', agencyId] as const,
  /** 여러 대행사의 요율 판을 한 번에(대행사 목록의 현재 요율, 개요의 요율 현황). ID 순서와 상관없이 같은 키다. */
  agencyRateBatch: (agencyIds: readonly string[]) =>
    [SALES_KEY_ROOT, 'agency-rate-batch', [...agencyIds].sort().join(',')] as const,
  /** 대행사 하나의 로그인 계정 목록. */
  agencyAccounts: (agencyId: string) => [SALES_KEY_ROOT, 'agency-accounts', agencyId] as const,
  /** 조회 날짜(YYYY-MM-DD)의 판매 구역 목록. */
  zones: (date: string) => [SALES_KEY_ROOT, 'zones', date] as const,
  /** 관리자 회원 하나의 판매자 유형 기간. */
  sellerTypePeriods: (memberId: string) => [SALES_KEY_ROOT, 'seller-type-periods', memberId] as const,
  /** 판매자 목록(기준일 유형·다음 기간·취소할 수 있는 기간). 조건이 모두 키에 들어간다. */
  sellers: (params: SellerListParams) =>
    [
      SALES_KEY_ROOT,
      'sellers',
      params.date,
      params.sellerType ?? '',
      params.keyword?.trim() ?? '',
      params.page,
      params.size,
    ] as const,
  /** 시도·시군구 기준 데이터. `parentCode` 가 없으면 그 단계 전체다. 기준 데이터라 변경으로 다시 부르지 않는다. */
  regions: (level: RegionLevel, parentCode?: string) => [SALES_KEY_ROOT, 'regions', level, parentCode ?? ''] as const,
  /** 두 유형의 요율표 판 전체. */
  rateTables: () => [SALES_KEY_ROOT, 'rate-tables'] as const,
  /** 할증 자치구 판 전체. */
  premiumDistricts: () => [SALES_KEY_ROOT, 'premium-districts'] as const,
  /** 기준일(YYYY-MM-DD)에 적용되는 요율표·할증 자치구. */
  effectiveCommission: (date: string) => [SALES_KEY_ROOT, 'effective-commission', date] as const,
};

/** 판매 정책 SWR 키. */
export type SalesKey = ReturnType<(typeof salesKeys)[keyof typeof salesKeys]>;

/** 키 앞부분. 이 값으로 시작하는 키를 모두 가리킨다(예: 모든 날짜의 기준일 적용 값). */
export type SalesKeyPrefix = readonly string[];

/** 데이터를 바꾼 일. 화면은 저장에 성공한 뒤 이 값으로 관련 키를 다시 불러온다. */
export type SalesChange =
  /** 판매 조건 판 등록·삭제. */
  | { type: 'PRICING_POLICY' }
  /** 대행사 등록(`agencyId` 없음)·수정. */
  | { type: 'AGENCY'; agencyId?: string }
  /** 대행사 요율 판 등록. */
  | { type: 'AGENCY_RATE'; agencyId: string }
  /** 대행사 로그인 계정 만들기·정지·해제·임시 비밀번호 발급. */
  | { type: 'AGENCY_ACCOUNT'; agencyId: string }
  /** 판매 구역 만들기·이름 바꾸기, 지역 넣기·빼기. */
  | { type: 'SALES_ZONE' }
  /** 요율 판 묶음 등록(인센티브형·급여형 요율표와 할증 자치구 중 켠 것). */
  | { type: 'COMMISSION_POLICY' }
  /** 판매자 유형 기간 등록·취소. */
  | { type: 'SELLER_TYPE'; memberId: string };

const ALL_AGENCIES: SalesKeyPrefix = [SALES_KEY_ROOT, 'agency'];
const ALL_EFFECTIVE_COMMISSION: SalesKeyPrefix = [SALES_KEY_ROOT, 'effective-commission'];
const ALL_AGENCY_RATE_BATCHES: SalesKeyPrefix = [SALES_KEY_ROOT, 'agency-rate-batch'];
const ALL_SELLER_LISTS: SalesKeyPrefix = [SALES_KEY_ROOT, 'sellers'];
const ALL_ZONE_LISTS: SalesKeyPrefix = [SALES_KEY_ROOT, 'zones'];

/** 변경 하나 뒤에 다시 불러올 키(앞부분). 변경한 목록과, 그 값을 보여 주는 대행사 상세·기준일 적용 값까지 고른다. */
export function salesRevalidationTargets(change: SalesChange): SalesKeyPrefix[] {
  switch (change.type) {
    case 'PRICING_POLICY':
      // 기준일 적용 값의 판매 조건은 이 목록에서 고른다.
      return [salesKeys.pricingPolicies()];
    case 'AGENCY':
      return [salesKeys.agencies(), change.agencyId ? salesKeys.agency(change.agencyId) : ALL_AGENCIES];
    case 'AGENCY_RATE':
      return [
        salesKeys.agencyRates(change.agencyId),
        salesKeys.agency(change.agencyId),
        salesKeys.agencies(),
        ALL_AGENCY_RATE_BATCHES,
      ];
    case 'AGENCY_ACCOUNT':
      return [salesKeys.agencyAccounts(change.agencyId)];
    case 'SALES_ZONE':
      // 구역 목록은 조회 날짜마다 키가 달라 모든 날짜를 다시 부른다.
      return [ALL_ZONE_LISTS];
    case 'COMMISSION_POLICY':
      // 묶음은 어느 영역을 켰든 요율표·할증 자치구 목록과 모든 날짜의 기준일 적용 값을 다시 부른다.
      return [salesKeys.rateTables(), salesKeys.premiumDistricts(), ALL_EFFECTIVE_COMMISSION];
    case 'SELLER_TYPE':
      // 판매자 목록은 기준일·유형 조건마다 키가 달라 모든 목록을 다시 부른다.
      return [salesKeys.sellerTypePeriods(change.memberId), ALL_SELLER_LISTS];
  }
}

/** SWR 키(원래 값)가 `prefix` 로 시작하는지. 문자열 키나 다른 화면의 키는 고르지 않는다. */
export const keyStartsWith = (key: unknown, prefix: SalesKeyPrefix): boolean =>
  Array.isArray(key) && key.length >= prefix.length && prefix.every((part, index) => key[index] === part);

/** 변경 하나 뒤에 다시 불러올 키를 고르는 함수. SWR `mutate(filter)` 에 넘긴다. */
export function salesRevalidationFilter(change: SalesChange): (key: unknown) => boolean {
  const targets = salesRevalidationTargets(change);
  return (key) => targets.some((prefix) => keyStartsWith(key, prefix));
}
