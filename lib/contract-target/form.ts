import type {
  ContractTarget,
  ContractTargetCreateInput,
  ContractTargetStatus,
  ContractTargetUpdateInput,
} from '../api/contract-target-model';

/** 백엔드 칸 길이와 같다. */
export const CONTRACT_TARGET_NAME_MAX_LENGTH = 100;
export const CONTRACT_TARGET_ADDRESS_MAX_LENGTH = 200;
export const CONTRACT_TARGET_MEMO_MAX_LENGTH = 500;
export const BUSINESS_NO_LENGTH = 10;

/** 계약 대상 등록·수정 폼. 등록 팝업과 계약 대상 화면이 함께 쓴다. */
export interface ContractTargetFormValues {
  name: string;
  /** 하이픈을 넣어도 된다. */
  businessNo: string;
  address: string;
  memo: string;
}

export type ContractTargetFormErrors = Partial<Record<keyof ContractTargetFormValues, string>>;

/** 사업자등록번호에서 하이픈(`-`)을 모두 빼고 앞뒤 공백을 뺀다. 다른 글자는 그대로 둔다(검사는 `validateContractTargetForm`). */
export function normalizeBusinessNo(value: string): string {
  return value.replaceAll('-', '').trim();
}

const BUSINESS_NO_PATTERN = new RegExp(`^\\d{${BUSINESS_NO_LENGTH}}$`);

/**
 * 칸별 오류. 문제가 없으면 `{}`. 글자 수는 앞뒤 공백을 뺀 길이로 센다.
 * - `name`: 필수, 100자까지(101자 오류). 공백뿐이면 오류.
 * - `businessNo`: 비우거나, `normalizeBusinessNo` 뒤 숫자 10자리. 9자리, 11자리, 숫자가 아닌 글자는 오류. 같은 번호가 있어도 막지 않는다.
 * - `address`: 비워도 되고 200자까지. `memo`: 비워도 되고 500자까지.
 */
export function validateContractTargetForm(values: ContractTargetFormValues): ContractTargetFormErrors {
  const errors: ContractTargetFormErrors = {};
  const name = values.name.trim();
  if (!name) errors.name = '이름을 입력하세요.';
  else if (name.length > CONTRACT_TARGET_NAME_MAX_LENGTH) errors.name = `이름은 ${CONTRACT_TARGET_NAME_MAX_LENGTH}자까지 쓸 수 있습니다.`;
  const businessNo = normalizeBusinessNo(values.businessNo);
  if (businessNo && !BUSINESS_NO_PATTERN.test(businessNo)) {
    errors.businessNo = `사업자등록번호는 숫자 ${BUSINESS_NO_LENGTH}자리로 입력하세요. 하이픈(-)은 넣어도 됩니다.`;
  }
  if (values.address.trim().length > CONTRACT_TARGET_ADDRESS_MAX_LENGTH) {
    errors.address = `주소는 ${CONTRACT_TARGET_ADDRESS_MAX_LENGTH}자까지 쓸 수 있습니다.`;
  }
  if (values.memo.trim().length > CONTRACT_TARGET_MEMO_MAX_LENGTH) {
    errors.memo = `메모는 ${CONTRACT_TARGET_MEMO_MAX_LENGTH}자까지 쓸 수 있습니다.`;
  }
  return errors;
}

/**
 * 등록 요청 본문. 글자는 앞뒤 공백을 빼고, 사업자등록번호는 `normalizeBusinessNo`를 거친다.
 * 비었거나 공백뿐인(번호는 하이픈뿐인) 선택 칸은 만들지 않는다.
 */
export function toContractTargetInput(values: ContractTargetFormValues): ContractTargetCreateInput {
  const optional = {
    businessNo: normalizeBusinessNo(values.businessNo),
    address: values.address.trim(),
    memo: values.memo.trim(),
  };
  return {
    name: values.name.trim(),
    ...Object.fromEntries(Object.entries(optional).filter(([, value]) => value !== '')),
  };
}

/** 수정 요청 본문. 규칙은 `toContractTargetInput`과 같고 `status`를 더한다. 비운 선택 칸은 보내지 않아 서버에서 비워진다. */
export function toContractTargetUpdateInput(
  values: ContractTargetFormValues,
  status: ContractTargetStatus,
): ContractTargetUpdateInput {
  return { ...toContractTargetInput(values), status };
}

/** 수정 폼의 처음 값. 없는 선택 칸은 `''`다. */
export function contractTargetFormValues(target: ContractTarget): ContractTargetFormValues {
  return { name: target.name, businessNo: target.businessNo ?? '', address: target.address ?? '', memo: target.memo ?? '' };
}

/** 비슷한 이름 후보를 서버에서 찾을 때 한꺼번에 보내는 검색어 수의 상한. */
export const MAX_SIMILAR_KEYWORDS = 4;

/**
 * 비슷한 이름 후보를 서버에서 찾을 검색어. 서버는 적은 글자를 그대로 품는 이름을 찾으므로, 적은 이름(앞뒤 공백 뺌),
 * 공백을 모두 뺀 이름, 공백으로 나눈 두 글자 이상의 낱말을 함께 찾는다. 같은 검색어는 한 번만, 앞에서부터 4개까지다.
 * 적은 이름이 비었으면 `[]`. 받은 결과는 `similarContractTargets`로 다시 거른다.
 */
export function similarSearchKeywords(name: string): string[] {
  const trimmed = name.trim();
  if (!trimmed) return [];
  const words = trimmed.split(/\s+/).filter((word) => word.length >= 2);
  return [...new Set([trimmed, trimmed.replace(/\s+/g, ''), ...words])].slice(0, MAX_SIMILAR_KEYWORDS);
}

/** 이름 비교용: 모든 공백을 빼고 영문을 소문자로. */
const nameKey = (name: string) => name.replace(/\s+/g, '').toLowerCase();

/**
 * 등록 팝업에서 적은 이름과 비슷한 기존 대상("이 대상 쓰기"로 고를 것). 막지는 않는다.
 * 이름을 비교할 때는 모든 공백을 빼고 영문 대소문자를 무시한다. 적은 이름이 비었으면 `[]`.
 * 한쪽 이름이 다른 쪽 이름을 품으면 비슷하다(같은 이름 포함). 사용 중지(`INACTIVE`)된 대상은 고를 수 없어 뺀다.
 * 이름이 같은 대상을 먼저, 나머지는 받은 순서대로 준다. 받은 목록은 바꾸지 않는다.
 */
export function similarContractTargets(name: string, candidates: readonly ContractTarget[]): ContractTarget[] {
  const key = nameKey(name);
  if (!key) return [];
  const similar = candidates.filter((target) => {
    if (target.status === 'INACTIVE') return false;
    const other = nameKey(target.name);
    return other !== '' && (other.includes(key) || key.includes(other));
  });
  return [...similar.filter((target) => nameKey(target.name) === key), ...similar.filter((target) => nameKey(target.name) !== key)];
}
