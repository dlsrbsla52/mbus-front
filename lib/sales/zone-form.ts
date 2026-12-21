import * as z from 'zod';
import type { SalesZoneCreateInput, SalesZoneDistrict, SalesZoneDistrictsInput, ZoneType } from '../api/zone-model';
import { notImplemented } from '../not-implemented';

export const ZONE_NAME_MAX_LENGTH = 50;
export const MAX_REGION_CODES = 50;

export interface SalesZoneFormValues {
  name: string;
  zoneType: ZoneType;
  /** 고르지 않았으면 `''`. */
  agencyId: string;
}

/**
 * 구역 만들기 폼. 이름은 앞뒤 공백을 뺀 1~50자다.
 * `PARTNER`인데 회사를 안 골랐으면 `agencyId` 칸에 오류를 단다. 다른 종류면 골라 둔 회사가 있어도 결과에서 `agencyId`를 뺀다.
 */
export function createSalesZoneSchema(): z.ZodType<SalesZoneCreateInput, SalesZoneFormValues> {
  return notImplemented();
}

export interface ZoneDistrictFormValues {
  sidoCode: string;
  /** 켜면 시도 전체. 골라 둔 시군구는 무시한다. */
  wholeSido: boolean;
  sigunguCodes: readonly string[];
  effectiveFrom: string;
}

export type ZoneDistrictFormErrors = Partial<Record<'sidoCode' | 'sigunguCodes' | 'effectiveFrom', string>>;

/**
 * 보낼 지역 코드. 시도 전체면 `[시도 2자리]`, 아니면 그 시도의 시군구 5자리만 고른 순서로, 겹치는 것은 하나로.
 * 시도 코드가 숫자 2자리가 아니면 `[]`. 앞 2자리가 다른 시군구는 뺀다(시도를 바꾸고 남은 값).
 */
export function toRegionCodes(values: Pick<ZoneDistrictFormValues, 'sidoCode' | 'wholeSido' | 'sigunguCodes'>): string[] {
  return notImplemented(values);
}

/** 칸별 오류. 문제가 없으면 `{}`. 시도 필수, 시도 전체가 아니면 시군구 1~50곳(51곳 오류), 적용 시작일은 달력에 있는 날짜(지난 날짜도 받는다). */
export function validateZoneDistrictForm(values: ZoneDistrictFormValues): ZoneDistrictFormErrors {
  return notImplemented(values);
}

/** 검사를 통과한 값을 요청 본문으로 바꾼다. */
export function toZoneDistrictsInput(values: ZoneDistrictFormValues): SalesZoneDistrictsInput {
  return notImplemented(values);
}

/** 조회 날짜에 아직 시작하지 않았으면 `SCHEDULED`, 시작했으면(시작일 당일 포함) `ACTIVE`. */
export function districtState(district: Pick<SalesZoneDistrict, 'effectiveFrom'>, date: string): 'ACTIVE' | 'SCHEDULED' {
  return notImplemented(district, date);
}

/** 빼기를 누르면 일어날 일. 마지막 적용일이 시작일보다 앞이면 `DELETE`(배정 삭제), 같거나 뒤면 `END`(그날까지 적용). 확인 문구에 쓴다. */
export function districtRemoval(effectiveFrom: string, effectiveTo: string): 'END' | 'DELETE' {
  return notImplemented(effectiveFrom, effectiveTo);
}

export type ZoneErrorField = 'name' | 'agencyId' | 'regionCodes';

/**
 * 서버 오류를 칸에 잇는다. `A0061`은 `name`, `A0059`는 `agencyId`, `A0058`·`A0060`은 `regionCodes`. 문구는 서버 메시지를 그대로 쓴다.
 * 서버 메시지가 비었으면 기본 문구를 쓴다. 다른 코드(`A0056`, `A0062` 등)와 응답이 없는 오류는 `null`.
 */
export function zoneFieldError(error: unknown): { field: ZoneErrorField; message: string } | null {
  return notImplemented(error);
}
