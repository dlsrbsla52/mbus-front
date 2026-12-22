import { toBookingApprovalFailure, type BookingApprovalFailure } from './booking-approval-model';
import type { SalesGrade, UnitPriceSource } from './partner-model';
import { optionalFields, requireAmount, requireBoolean, requireFields, requireListOf, requireText } from './response-values';
import type { PaymentPlan } from './sales-model';

// 설계 변경 2(확정 단계): 승인은 건별이고 날짜와 계약 대상을 받지 않는다. 기간, 계약 대상, 부킹일, 납부 방식, 단가는 확정에 붙는다.

// ── 요청

/** 승인(`POST .../approve`). 건별 결과(`BookingProcessResponse`)다. 회사가 섞여도 된다. 사유는 선택(500자까지)이고 파트너에게 보인다. */
export interface BookingApproveInput {
  bookingIds: string[];
  reason?: string;
}

/** 확정 되돌리기(`POST .../confirm/revert`). 건별 결과다. 사유는 필수(1~500자)이고 파트너에게 보인다. */
export interface BookingRevertInput {
  bookingIds: string[];
  reason: string;
}

/** 확정 줄의 글자 칸 넷. 각 500자. 나중에 채우거나 고칠 수 있다. */
export interface ConfirmNotesInput {
  /** 시안. */
  creativeNote?: string;
  /** 관리보고일자. */
  reportNote?: string;
  /** 교체. */
  replacementNote?: string;
  /** 비고. */
  note?: string;
}

/**
 * 확정 요청의 부킹 한 건. `unitPrice`는 사람이 바꾼 단가만 넣는다(넣으면 출처가 `MANUAL`이다). 없으면 서버가
 * 정류장 예외 단가 → 오늘 적용되는 등급별 단가 순서로 정한다. `regionName`은 정류장에 지역이 없을 때만 쓰인다.
 */
export interface BookingConfirmItemInput extends ConfirmNotesInput {
  bookingId: string;
  unitPrice?: number;
  regionName?: string;
}

/**
 * 확정과 미리 확인(`POST .../confirm`, `.../confirm/check`). 같은 회사의 가부킹 완료 1~100건을 한 번에 확정하고 전부 되거나 하나도 되지 않는다.
 * 날짜는 `YYYY-MM-DD`(서비스가 `toApiLocalDate`를 거친다). 시작일은 지난 날이어도 되고, 종료일은 시작일과 같거나 뒤, 부킹일은 아무 날짜나 된다.
 * `items`는 `bookingIds`의 부킹마다 하나이고 같은 순서다(부킹이 어긋나면 400).
 */
export interface BookingConfirmInput {
  bookingIds: string[];
  contractTargetId: string;
  bookingDate: string;
  contractStartDate: string;
  contractEndDate: string;
  paymentType: PaymentPlan;
  items: BookingConfirmItemInput[];
}

/** 확정 정보 수정의 부킹 한 건. 단가와 지역만 덮는다(없으면 지금 줄의 값을 둔다). 글자 칸은 받지 않는다. */
export type BookingConfirmUpdateItemInput = Pick<BookingConfirmItemInput, 'bookingId' | 'unitPrice' | 'regionName'>;

/** 확정 정보 수정(`POST .../confirm/update`). 같은 회사의 확정 1~100건. 고른 부킹만 새 그룹으로 옮기고, 하나라도 걸리면 아무것도 바꾸지 않는다. */
export interface BookingConfirmUpdateInput extends Omit<BookingConfirmInput, 'items'> {
  items: BookingConfirmUpdateItemInput[];
}

// ── 응답

/** 걸린 부킹 하나. 모양은 설계 변경 1의 승인 실패와 같다(`R0008`이면 겹친 계약이 있다). */
export type BookingConfirmFailure = BookingApprovalFailure;

/**
 * 확정할 때 저장할(미리 확인이면 저장될) 부킹 한 건의 값. 화면은 이 값으로 단가와 지역 칸을 채운다.
 * 등급이 없으면(`R0015`) `grade`가, 단가가 없으면(`R0020`) `unitPrice`·`unitPriceSource`가 없다.
 */
export interface BookingConfirmItem {
  bookingId: string;
  arsNo?: string;
  stopName: string;
  grade?: SalesGrade;
  unitPrice?: number;
  unitPriceSource?: UnitPriceSource;
  regionName?: string;
}

/**
 * 확정, 미리 확인, 확정 정보 수정의 결과. 하나라도 걸리면 `confirmed`가 거짓이고 아무것도 저장되지 않았다.
 * 미리 확인에는 `confirmGroupId`가 없고 `confirmed`는 확정할 수 있는지다.
 */
export interface BookingConfirmResponse {
  confirmed: boolean;
  confirmGroupId?: string;
  items: BookingConfirmItem[];
  failures: BookingConfirmFailure[];
}

// ── 응답 변환 (규칙은 `response-values.ts`)

/**
 * `confirmed`, `items`, `failures`는 필수이고 `confirmGroupId`는 선택이다. 목록 순서는 받은 그대로 둔다.
 * - 건마다 `bookingId`·`stopName`이 필수 글자, `arsNo`·`grade`·`unitPriceSource`·`regionName`이 선택 글자,
 *   `unitPrice`가 선택 금액(숫자 또는 숫자 글자 `'12345.00'`, `requireAmount`)이다. 모르는 등급과 출처는 그대로 둔다.
 * - 실패의 규칙은 설계 변경 1의 승인 실패와 같다(`bookingId`·`errorCode`·`message`·`conflicts` 필수, 겹친 계약은 네 칸 필수).
 * 계약에 없는 칸은 버린다.
 */
export function toBookingConfirmResponse(raw: unknown): BookingConfirmResponse {
  const fields = requireFields(raw, '확정 결과');
  return {
    confirmed: requireBoolean(fields, 'confirmed'),
    ...optionalFields(fields, requireText, 'confirmGroupId'),
    items: requireListOf(fields.items, '확정 값', toBookingConfirmItem),
    failures: requireListOf(fields.failures, '걸린 부킹', toBookingApprovalFailure),
  };
}

function toBookingConfirmItem(raw: unknown): BookingConfirmItem {
  const fields = requireFields(raw, '확정 값');
  return {
    bookingId: requireText(fields, 'bookingId'),
    stopName: requireText(fields, 'stopName'),
    ...optionalFields(fields, requireText, 'arsNo'),
    ...optionalFields(fields, requireText<SalesGrade>, 'grade'),
    ...optionalFields(fields, requireAmount, 'unitPrice'),
    ...optionalFields(fields, requireText<UnitPriceSource>, 'unitPriceSource'),
    ...optionalFields(fields, requireText, 'regionName'),
  };
}
