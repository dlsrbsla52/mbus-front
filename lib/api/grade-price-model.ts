import type { SalesGrade } from './partner-model';
import { requireAmount, requireFields, requireText } from './response-values';

// 설계 변경 2(판매 정책 개정): 등급별 월 단가. 관리자가 적용 시작일과 함께 등록하고, 고치지 않고 새 줄을 쌓는다.

/** 오늘(한국 날짜) 기준 상태. 등급마다 적용 중(`CURRENT`)은 하나이고, 앞날은 적용 예정, 새 단가로 바뀐 것은 지난 단가다. */
export const GRADE_PRICE_STATES = ['SCHEDULED', 'CURRENT', 'SUPERSEDED'] as const;
export type GradePriceState = (typeof GRADE_PRICE_STATES)[number];

export const GRADE_PRICE_STATE_LABEL: Record<GradePriceState, string> = {
  SCHEDULED: '적용 예정',
  CURRENT: '적용 중',
  SUPERSEDED: '지난 단가',
};

/** 등급별 단가 한 줄(`GET /api/v1/admin/stop/grade-prices` 항목). 날짜는 `YYYY-MM-DD`, 금액은 원 단위 정수다. */
export interface GradePrice {
  id: string;
  grade: SalesGrade;
  effectiveFrom: string;
  monthlyPrice: number;
  state: GradePriceState;
  createdBy: string;
  createdAt: string;
}

/** 등록 요청. 적용 시작일은 오늘(한국 날짜)부터, 금액은 0보다 큰 정수 원이다. 같은 등급과 시작일이 있으면 409 `S0028`. */
export interface GradePriceCreateInput {
  grade: SalesGrade;
  effectiveFrom: string;
  monthlyPrice: number;
}

/**
 * 응답 한 줄. `id`·`grade`·`effectiveFrom`·`state`·`createdBy`·`createdAt`은 필수 글자, `monthlyPrice`는 필수 금액이다
 * (숫자 또는 숫자 글자 `'1000000.00'`, `requireAmount`). 모르는 등급과 상태는 그대로 둔다. 계약에 없는 칸은 버린다.
 */
export function toGradePrice(raw: unknown): GradePrice {
  const fields = requireFields(raw, '등급별 단가');
  return {
    id: requireText(fields, 'id'),
    grade: requireText(fields, 'grade'),
    effectiveFrom: requireText(fields, 'effectiveFrom'),
    monthlyPrice: requireAmount(fields, 'monthlyPrice'),
    state: requireText(fields, 'state'),
    createdBy: requireText(fields, 'createdBy'),
    createdAt: requireText(fields, 'createdAt'),
  };
}
