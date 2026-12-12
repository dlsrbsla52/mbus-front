import type { ApiSchema } from './schema';

/**
 * 시도·시군구 기준 데이터(행정안전부 법정동코드). 시도 2자리, 시군구 5자리이고 시군구 코드 앞 2자리가 상위 시도다.
 * 할증 자치구는 이 코드로 고르고 저장한다. 코드에 정한 지역(기본 시도 등)을 두지 않는다.
 */

export const REGION_LEVELS = ['SIDO', 'SIGUNGU'] as const;

export type RegionLevel = (typeof REGION_LEVELS)[number];

export interface Region {
  code: string;
  /** 시도는 전체 이름, 시군구는 시도 이름을 뺀 이름(예: 종로구). */
  name: string;
  level: RegionLevel;
  /** 상위 시도 코드. 시도는 `null`. */
  parentCode: string | null;
}

/** `GET /api/v1/admin/regions` 항목 원형(iam `AdminRegionResponse`). */
export type RegionRaw = ApiSchema<'AdminRegionResponse'>;

const isRegionLevel = (value: string): value is RegionLevel => (REGION_LEVELS as readonly string[]).includes(value);

export function toRegion(raw: RegionRaw): Region {
  if (!isRegionLevel(raw.level)) throw new Error(`서버 응답 형식이 맞지 않습니다: 지역 단계(${raw.level})를 알 수 없습니다.`);
  return { code: raw.code, name: raw.name, level: raw.level, parentCode: raw.parentCode ?? null };
}

const SIDO_CODE = /^\d{2}$/;
const SIGUNGU_CODE = /^\d{5}$/;

/** 시도 코드 형식(2자리 숫자). 예전에 자유 문자열로 저장한 값은 아니다. */
export const isSidoCode = (value: string): boolean => SIDO_CODE.test(value);

/** 시도·시군구 코드 짝이 맞는지(형식, 시군구 앞 2자리 = 시도). 기준 데이터에 있는지는 따로 본다. */
export const isRegionPair = (sidoCode: string, sigunguCode: string): boolean =>
  SIDO_CODE.test(sidoCode) && SIGUNGU_CODE.test(sigunguCode) && sigunguCode.startsWith(sidoCode);

/** 코드 → 지역. 시도와 시군구를 함께 담는다. */
export type RegionLookup = ReadonlyMap<string, Region>;

export const buildRegionLookup = (...lists: readonly (readonly Region[])[]): RegionLookup =>
  new Map(lists.flat().map((region) => [region.code, region]));

/**
 * 할증 자치구 하나의 표시 이름.
 * - `known`: 기준 데이터에 있는 시군구이고 상위가 함께 저장한 시도다 → "서울특별시 종로구".
 * - `unknown`: 기준 데이터에 없거나 짝이 맞지 않는다(예전에 자유 문자열로 저장한 판) → 원문 그대로, "코드 확인 필요".
 * - `pending`: 기준 데이터를 아직 못 읽었다 → 원문 그대로(판단하지 않는다).
 */
export interface DistrictLabel {
  text: string;
  status: 'known' | 'unknown' | 'pending';
}

export function districtLabel(
  district: { sidoCode: string; sigunguCode: string },
  lookup: RegionLookup | null | undefined,
): DistrictLabel {
  const raw = `${district.sidoCode} ${district.sigunguCode}`;
  if (!lookup) return { text: raw, status: 'pending' };
  const sigungu = lookup.get(district.sigunguCode);
  const sido = lookup.get(district.sidoCode);
  if (
    !sigungu ||
    !sido ||
    sigungu.level !== 'SIGUNGU' ||
    sido.level !== 'SIDO' ||
    sigungu.parentCode !== sido.code
  ) {
    return { text: raw, status: 'unknown' };
  }
  return { text: `${sido.name} ${sigungu.name}`, status: 'known' };
}

/** 편집 표에서 `index` 행을 뺀 다른 행이 이미 고른 시군구 코드(같은 시군구를 두 번 고르지 않게, 백엔드 A0043). */
export const takenSigunguCodes = (
  districts: readonly { sigunguCode: string }[],
  exceptIndex: number,
): Set<string> =>
  new Set(districts.filter((_, index) => index !== exceptIndex).map((district) => district.sigunguCode).filter(Boolean));
