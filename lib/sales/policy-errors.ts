import { RESULT_CODES, extractApiError, fieldErrorsOf, resultCodeOf } from '../api/result-codes';

/**
 * 요율 판 묶음 등록 실패를 폼 칸에 잇는다. 칸이 정해진 거절(시작일·구간 칸·자치구)과 400 `00260` 의 칸별 오류는
 * 해당 칸(또는 자치구 표)에 달고, 나머지는 드로어 맨 위 문구로 보인다.
 */

/** 폼 칸 경로(react-hook-form)와 문구. */
export interface FormErrorTarget {
  path: string;
  message: string;
}

export interface PolicyErrorMapping {
  fields: FormErrorTarget[];
  /** 칸에 달지 못한 문구. 없으면 `null`. */
  general: string | null;
}

/** 할증 자치구 표 전체에 다는 경로. */
export const DISTRICT_TABLE_PATH = 'premiumDistricts.districts';

const RATE_FIELDS: Record<'incentive' | 'salaried', readonly string[]> = {
  incentive: ['baseRate', 'premiumRate'],
  salaried: ['baseRate', 'premiumRate', 'lowTierCount', 'lowTierRate', 'premiumCountsTowardTier'],
};

/**
 * 백엔드 요청 본문 경로 → 폼 칸 경로. 모르는 경로는 `null`.
 * `incentive.baseRate` → 그대로, `premiumDistricts[0].sigunguCode` → `premiumDistricts.districts.0.sigunguCode`,
 * `premiumDistricts` → 자치구 표.
 */
export function policyFormPath(field: string): string | null {
  if (field === 'effectiveFrom' || field === 'reason') return field;
  const rate = /^(incentive|salaried)\.(\w+)$/.exec(field);
  if (rate) {
    const [, area, name] = rate as unknown as [string, 'incentive' | 'salaried', string];
    return RATE_FIELDS[area].includes(name) ? field : null;
  }
  const district = /^premiumDistricts\[(\d+)\]\.(sidoCode|sigunguCode)$/.exec(field);
  if (district) return `${DISTRICT_TABLE_PATH}.${district[1]}.${district[2]}`;
  if (/^premiumDistricts(\[\d+\])?$/.test(field)) return DISTRICT_TABLE_PATH;
  return null;
}

/** 결과 코드마다 문구를 달 칸. */
const CODE_TARGET: Record<string, string> = {
  [RESULT_CODES.COMMISSION_EFFECTIVE_FROM_CLOSED]: 'effectiveFrom',
  [RESULT_CODES.COMMISSION_TIER_FIELDS_REQUIRED]: 'salaried.lowTierCount',
  [RESULT_CODES.COMMISSION_TIER_FIELDS_NOT_ALLOWED]: 'incentive.baseRate',
  [RESULT_CODES.PREMIUM_DISTRICT_DUPLICATED]: DISTRICT_TABLE_PATH,
  [RESULT_CODES.PREMIUM_DISTRICT_REGION_INVALID]: DISTRICT_TABLE_PATH,
};

export function policyVersionErrors(error: unknown, fallback: string): PolicyErrorMapping {
  const code = resultCodeOf(error);
  if (code && CODE_TARGET[code]) {
    return { fields: [{ path: CODE_TARGET[code], message: extractApiError(error, fallback) }], general: null };
  }
  if (code === RESULT_CODES.VALIDATION_FAIL_FIELD) {
    const fields: FormErrorTarget[] = [];
    const rest: string[] = [];
    for (const { field, message } of fieldErrorsOf(error)) {
      const path = policyFormPath(field);
      if (path) fields.push({ path, message });
      else rest.push(message);
    }
    if (fields.length > 0) return { fields, general: rest.length ? rest.join('\n') : null };
  }
  return { fields: [], general: extractApiError(error, fallback) };
}
