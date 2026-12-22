import { isValidLocalDate } from '../api/date-serializer';
import { SALES_GRADES } from '../api/grade-model';
import type { GradePrice, GradePriceCreateInput } from '../api/grade-price-model';
import type { SalesGrade } from '../api/partner-model';
import { RESULT_CODES, resultCodeOf } from '../api/result-codes';
import { parseWonAmount } from '../won-amount';

// 설계 변경 2(판매 정책 개정): 등급별 월 단가 등록 폼과 지울 수 있는 줄. 확정할 때 정류장 예외 단가가 없으면 이 단가를 쓴다.

/** 등급별 단가 등록 폼. */
export interface GradePriceFormValues {
  /** 고른 등급. 고르지 않았으면 `''`. */
  grade: SalesGrade | '';
  /** 적용 시작일(`YYYY-MM-DD`). */
  effectiveFrom: string;
  /** 월 단가 칸의 글자(원). */
  monthlyPrice: string;
}

export type GradePriceFormErrors = Partial<Record<keyof GradePriceFormValues, string>>;

/**
 * 칸별 오류. 문제가 없으면 `{}`.
 * - `grade`: `SALES_GRADES`(`SSA`, `SA`, `A`, `B`) 가운데 하나.
 * - `effectiveFrom`: 달력에 있는 날짜이고 `today` 이상(오늘은 된다, 어제는 오류).
 * - `monthlyPrice`: `parseWonAmount`(`lib/won-amount.ts`)를 통과해야 한다(0보다 큰 정수 원).
 */
export function validateGradePriceForm(values: GradePriceFormValues, today: string): GradePriceFormErrors {
  const errors: GradePriceFormErrors = {};
  if (!isSalesGrade(values.grade)) errors.grade = '등급을 고르세요.';
  if (!isValidLocalDate(values.effectiveFrom)) errors.effectiveFrom = '적용 시작일을 고르세요.';
  else if (values.effectiveFrom < today) errors.effectiveFrom = '적용 시작일은 오늘부터 고를 수 있습니다.';
  if (parseWonAmount(values.monthlyPrice) === null) errors.monthlyPrice = '월 단가는 0보다 큰 원 단위 숫자로 입력하세요.';
  return errors;
}

const isSalesGrade = (grade: string): grade is SalesGrade => (SALES_GRADES as readonly string[]).includes(grade);

/**
 * 등록 요청 본문. 등급과 날짜는 받은 그대로(날짜는 서비스가 `toApiLocalDate`를 거친다), 금액은 `parseWonAmount`로 읽은 숫자다.
 * 등급이 비었거나 금액이 `parseWonAmount`를 통과하지 않으면 던진다. 받은 값은 바꾸지 않는다.
 */
export function toGradePriceRequest(values: GradePriceFormValues): GradePriceCreateInput {
  const monthlyPrice = parseWonAmount(values.monthlyPrice);
  if (!isSalesGrade(values.grade) || monthlyPrice === null) throw new Error('등급이나 월 단가가 맞지 않습니다.');
  return { grade: values.grade, effectiveFrom: values.effectiveFrom, monthlyPrice };
}

/**
 * 지울 수 있는 줄인지. 적용 시작일이 `today`이거나 그 뒤면 참(잘못 넣은 것을 그날 고칠 수 있게), 어제까지 시작했으면 거짓이다.
 * 상태(`state`)가 아니라 날짜로 본다. 확정한 값은 따로 복사돼 있어 지워도 바뀌지 않는다.
 */
export function canDeleteGradePrice(price: Pick<GradePrice, 'effectiveFrom'>, today: string): boolean {
  return price.effectiveFrom >= today;
}

/**
 * 등록이 거절된 오류를 칸에 잇는다. `S0028`(같은 등급과 적용 시작일)은 `effectiveFrom`에 달고 서버 메시지를 쓴다(비었으면 기본 문구).
 * 다른 코드, 응답이 없는 오류, `null`은 `null`이다(폼 전체 오류로 보인다).
 */
export function gradePriceFieldError(error: unknown): { field: 'effectiveFrom'; message: string } | null {
  if (resultCodeOf(error) !== RESULT_CODES.GRADE_PRICE_DUPLICATED) return null;
  const message = (error as { response?: { data?: { message?: unknown } } }).response?.data?.message;
  return {
    field: 'effectiveFrom',
    message: typeof message === 'string' && message.trim() ? message : '이 등급에 같은 적용 시작일의 단가가 이미 있습니다.',
  };
}
