import { optionalFields, requireFields, requireText } from './response-values';

/** 계약 대상의 상태. 지우지 않고 사용 중지한다. 승인할 때는 사용 중인 대상만 고른다. */
export const CONTRACT_TARGET_STATUSES = ['ACTIVE', 'INACTIVE'] as const;
export type ContractTargetStatus = (typeof CONTRACT_TARGET_STATUSES)[number];

export const CONTRACT_TARGET_STATUS_LABEL: Record<ContractTargetStatus, string> = {
  ACTIVE: '사용 중',
  INACTIVE: '사용 중지',
};

/**
 * 계약 대상(병원 등). 가부킹 완료와 나중의 계약이 `id`로 가리킨다. 같은 이름, 같은 사업자등록번호도 따로 등록된다.
 * `businessNo`는 숫자 10자리다. `address`는 이름이 같은 대상을 사람이 구분하는 데 쓴다.
 */
export interface ContractTarget {
  id: string;
  name: string;
  businessNo?: string;
  address?: string;
  memo?: string;
  status: ContractTargetStatus;
  createdAt: string;
}

/** `keyword`는 이름·사업자등록번호·주소에서 찾는다(하이픈을 넣은 번호도 찾는다). 최근 등록순이다. */
export interface ContractTargetListParams {
  keyword?: string;
  status?: ContractTargetStatus;
  page?: number;
  size?: number;
}

export interface ContractTargetCreateInput {
  name: string;
  businessNo?: string;
  address?: string;
  memo?: string;
}

/** 수정은 모든 칸을 다시 보낸다. 선택 칸을 보내지 않으면 비운다. */
export interface ContractTargetUpdateInput extends ContractTargetCreateInput {
  status: ContractTargetStatus;
}

/**
 * 규칙은 `response-values.ts`. `id`·`name`·`status`·`createdAt`은 필수, `businessNo`·`address`·`memo`는 선택이다.
 * 계약에 없는 칸(등록한 사람, 고친 일시 등)은 버리고, 모르는 상태는 그대로 둔다.
 */
export function toContractTarget(raw: unknown): ContractTarget {
  const fields = requireFields(raw, '계약 대상');
  return {
    id: requireText(fields, 'id'),
    name: requireText(fields, 'name'),
    status: requireText<ContractTargetStatus>(fields, 'status'),
    createdAt: requireText(fields, 'createdAt'),
    ...optionalFields(fields, requireText, 'businessNo', 'address', 'memo'),
  };
}
