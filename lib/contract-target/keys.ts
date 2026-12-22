import type { ContractTargetListParams } from '../api/contract-target-model';

export const CONTRACT_TARGET_KEY_ROOT = 'admin-contract-target';

const DEFAULT_PAGE_SIZE = 20;

export type ContractTargetKey = readonly [typeof CONTRACT_TARGET_KEY_ROOT, string, ...(string | number)[]];

/**
 * 계약 대상 화면과 승인 드로어의 대상 검색이 함께 쓰는 키. 규칙은 `partnerKeys`와 같다.
 * 모든 조건(검색어, 상태, 페이지, 크기)이 키에 들어간다. 검색어는 앞뒤 공백을 빼고, 없는 값은 `''`, `page`를 생략하면 0, `size`를 생략하면 20과 같은 키다.
 */
export const contractTargetKeys = {
  list: ({ keyword, status, page = 0, size = DEFAULT_PAGE_SIZE }: ContractTargetListParams): ContractTargetKey => [
    CONTRACT_TARGET_KEY_ROOT,
    'list',
    keyword?.trim() ?? '',
    status ?? '',
    page,
    size,
  ],
  detail: (id: string): ContractTargetKey => [CONTRACT_TARGET_KEY_ROOT, 'detail', id],
  /** 등록 드로어의 비슷한 이름 후보. 적은 이름은 앞뒤 공백을 뺀다. */
  similar: (name: string): ContractTargetKey => [CONTRACT_TARGET_KEY_ROOT, 'similar', name.trim()],
};

/** 계약 대상 키면 참. 등록·수정 뒤 목록과 상세를 모두 다시 읽는다. 문자열, `null`, 빈 배열, 다른 화면의 키는 거짓이다. */
export function isContractTargetKey(key: unknown): boolean {
  return Array.isArray(key) && key[0] === CONTRACT_TARGET_KEY_ROOT;
}
