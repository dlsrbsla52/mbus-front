import * as z from 'zod';
import { isRegionPair, isSidoCode, type Region } from '../api/region-model';
import { RESULT_CODES, extractApiError, resultCodeOf } from '../api/result-codes';
import {
  ZONE_TYPES,
  type SalesZoneCreateInput,
  type SalesZoneDistrict,
  type SalesZoneDistrictsInput,
  type ZoneType,
} from '../api/zone-model';
import { localDateIssue } from './validation';

export const ZONE_NAME_MAX_LENGTH = 50;
export const MAX_REGION_CODES = 50;

export interface SalesZoneFormValues {
  name: string;
  zoneType: ZoneType;
  /** 고르지 않았으면 `''`. */
  agencyId: string;
}

const zoneName = z
  .string()
  .trim()
  .min(1, '구역 이름을 입력하세요.')
  .max(ZONE_NAME_MAX_LENGTH, `구역 이름은 ${ZONE_NAME_MAX_LENGTH}자 이하로 입력하세요.`);

/**
 * 구역 만들기 폼. 이름은 앞뒤 공백을 뺀 1~50자다.
 * `PARTNER`인데 회사를 안 골랐으면 `agencyId` 칸에 오류를 단다. 다른 종류면 골라 둔 회사가 있어도 결과에서 `agencyId`를 뺀다.
 */
export function createSalesZoneSchema(): z.ZodType<SalesZoneCreateInput, SalesZoneFormValues> {
  return z
    .object({
      name: zoneName,
      zoneType: z.enum(ZONE_TYPES, { message: '구역 종류를 선택하세요.' }),
      agencyId: z.string(),
    })
    .superRefine((values, ctx) => {
      if (values.zoneType === 'PARTNER' && !values.agencyId) {
        ctx.addIssue({ code: 'custom', path: ['agencyId'], message: '파트너를 선택하세요.' });
      }
    })
    .transform(
      ({ name, zoneType, agencyId }): SalesZoneCreateInput =>
        zoneType === 'PARTNER' ? { name, zoneType, agencyId } : { name, zoneType },
    );
}

/** 구역 이름 바꾸기 폼. 이름 규칙은 구역 만들기와 같다. */
export function createZoneRenameSchema(): z.ZodType<{ name: string }, { name: string }> {
  return z.object({ name: zoneName });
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
  const { sidoCode, wholeSido, sigunguCodes } = values;
  if (!isSidoCode(sidoCode)) return [];
  if (wholeSido) return [sidoCode];
  return [...new Set(sigunguCodes.filter((code) => isRegionPair(sidoCode, code)))];
}

/** 칸별 오류. 문제가 없으면 `{}`. 시도 필수, 시도 전체가 아니면 시군구 1~50곳(51곳 오류), 적용 시작일은 달력에 있는 날짜(지난 날짜도 받는다). */
export function validateZoneDistrictForm(values: ZoneDistrictFormValues): ZoneDistrictFormErrors {
  const errors: ZoneDistrictFormErrors = {};
  if (!isSidoCode(values.sidoCode)) {
    errors.sidoCode = '시/도를 선택하세요.';
  } else {
    const count = toRegionCodes(values).length;
    if (count === 0) errors.sigunguCodes = '시군구를 하나 이상 선택하세요.';
    else if (count > MAX_REGION_CODES) errors.sigunguCodes = `시군구는 한 번에 ${MAX_REGION_CODES}곳까지 넣을 수 있습니다.`;
  }
  const dateIssue = localDateIssue(values.effectiveFrom);
  if (dateIssue) errors.effectiveFrom = dateIssue;
  return errors;
}

/** 검사를 통과한 값을 요청 본문으로 바꾼다. */
export function toZoneDistrictsInput(values: ZoneDistrictFormValues): SalesZoneDistrictsInput {
  return { regionCodes: toRegionCodes(values), effectiveFrom: values.effectiveFrom };
}

/** 배정된 지역의 이름. 시도는 `시도 전체`, 시군구는 `시도 시군구`다(시군구 이름만으로는 어느 시도인지 모른다). 시도 목록을 못 읽었으면 시군구 이름만 쓴다. */
export function zoneRegionLabel(
  { regionCode, regionName }: Pick<SalesZoneDistrict, 'regionCode' | 'regionName'>,
  sidos: readonly Region[] | undefined,
): string {
  if (isSidoCode(regionCode)) return `${regionName} 전체`;
  const sido = sidos?.find((region) => region.code === regionCode.slice(0, 2));
  return sido ? `${sido.name} ${regionName}` : regionName;
}

/** 조회 날짜에 아직 시작하지 않았으면 `SCHEDULED`, 시작했으면(시작일 당일 포함) `ACTIVE`. */
export function districtState(district: Pick<SalesZoneDistrict, 'effectiveFrom'>, date: string): 'ACTIVE' | 'SCHEDULED' {
  return district.effectiveFrom > date ? 'SCHEDULED' : 'ACTIVE';
}

/** 빼기를 누르면 일어날 일. 마지막 적용일이 시작일보다 앞이면 `DELETE`(배정 삭제), 같거나 뒤면 `END`(그날까지 적용). 확인 문구에 쓴다. */
export function districtRemoval(effectiveFrom: string, effectiveTo: string): 'END' | 'DELETE' {
  return effectiveTo < effectiveFrom ? 'DELETE' : 'END';
}

export type ZoneErrorField = 'name' | 'agencyId' | 'regionCodes';

/** 결과 코드마다 문구를 달 칸과, 서버 메시지가 없을 때 쓸 문구. */
const ZONE_ERROR_TARGET: Record<string, { field: ZoneErrorField; fallback: string }> = {
  [RESULT_CODES.SALES_ZONE_NAME_DUPLICATED]: { field: 'name', fallback: '같은 이름의 판매 구역이 이미 있습니다.' },
  [RESULT_CODES.SALES_ZONE_AGENCY_MISMATCH]: { field: 'agencyId', fallback: '구역 종류와 파트너가 맞지 않습니다.' },
  [RESULT_CODES.SALES_ZONE_DISTRICT_OVERLAP]: { field: 'regionCodes', fallback: '같은 기간에 이미 구역에 들어 있는 지역입니다.' },
  [RESULT_CODES.SALES_ZONE_REGION_INVALID]: { field: 'regionCodes', fallback: '지금 쓰는 지역이 아닙니다. 지역을 다시 선택하세요.' },
};

/**
 * 서버 오류를 칸에 잇는다. `A0061`은 `name`, `A0059`는 `agencyId`, `A0058`·`A0060`은 `regionCodes`. 문구는 서버 메시지를 그대로 쓴다.
 * 서버 메시지가 비었으면 기본 문구를 쓴다. 다른 코드(`A0056`, `A0062` 등)와 응답이 없는 오류는 `null`.
 */
export function zoneFieldError(error: unknown): { field: ZoneErrorField; message: string } | null {
  const target = ZONE_ERROR_TARGET[resultCodeOf(error) ?? ''];
  if (!target) return null;
  return { field: target.field, message: extractApiError(error, target.fallback) || target.fallback };
}
