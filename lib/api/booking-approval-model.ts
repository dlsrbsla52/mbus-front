import { optionalFields, requireBoolean, requireFields, requireListOf, requireNumber, requireText } from './response-values';

// ── 요청

/**
 * 승인(가부킹 완료)과 미리 확인의 요청. 같은 회사의 가부킹 신청 1~100건을 한 번에 승인하고, 시작일·종료일·계약 대상이 모두 같다.
 * 날짜는 `YYYY-MM-DD`이고 종료일도 포함한다(시작일과 같은 날 가능).
 */
export interface BookingApprovalInput {
  bookingIds: string[];
  contractStartDate: string;
  contractEndDate: string;
  contractTargetId: string;
  reason?: string;
}

/** 가부킹 완료의 기간과 계약 대상 고치기. 같은 회사의 가부킹 완료만 받고, 사유는 없다. */
export interface BookingApprovalUpdateInput {
  bookingIds: string[];
  contractStartDate: string;
  contractEndDate: string;
  contractTargetId: string;
}

/**
 * 기한 변경. 가부킹 신청과 완료에서 지금보다 뒤면 앞당기기·미루기 모두 된다.
 * `noExpiry`가 참이면 만료 없음이고 `holdExpiresAt`을 보내지 않는다. 거짓이면 `holdExpiresAt`을 반드시 보낸다.
 */
export interface HoldChangeInput {
  bookingIds: string[];
  noExpiry: boolean;
  holdExpiresAt?: string;
}

// ── 응답

/** 넣은 기간과 겹친 계약. 계약자는 회원 이름, 회원이 없으면 계약 이름이다. 날짜는 `YYYY-MM-DD`이고 종료일도 포함한다. */
export interface ApprovalConflict {
  contractId: string;
  contractorName: string;
  startDate: string;
  endDate: string;
}

/** 걸린 부킹 하나. 겹친 계약은 계약이 겹쳤을 때(`R0008`)만 있고 다른 이유면 빈 목록이다. */
export interface BookingApprovalFailure {
  bookingId: string;
  /** 없는 부킹(`R0017`)이면 없다. */
  stopName?: string;
  errorCode: string;
  message: string;
  conflicts: ApprovalConflict[];
}

/**
 * 승인, 미리 확인, 승인 정보 수정의 결과. 전부 되거나 하나도 되지 않는다.
 * 하나라도 걸리면 `approved`가 거짓이고 아무것도 저장되지 않았다. 미리 확인에는 `approvalGroupId`가 없고 `approved`는 승인할 수 있는지다.
 */
export interface BookingApprovalResponse {
  approved: boolean;
  approvalGroupId?: string;
  failures: BookingApprovalFailure[];
}

/** 기본 유지 기간. 신청과 승인 때 읽는다. `noExpiry`가 참이면 만료 없음, 아니면 `defaultHoldDays`일(1~365). 바꿔도 이미 있는 부킹은 그대로다. */
export interface BookingSetting {
  noExpiry: boolean;
  defaultHoldDays?: number;
}

/** 설정 저장 요청. 규칙은 `HoldChangeInput`과 같다: 만료 없음이면 일수를 보내지 않고, 아니면 반드시 보낸다. */
export type BookingSettingInput = BookingSetting;

// ── 응답 변환 (규칙은 `response-values.ts`)

/**
 * `approved`와 `failures`는 필수이고 `approvalGroupId`는 선택이다. 실패마다 `bookingId`·`errorCode`·`message`와 `conflicts` 목록이 필수다.
 * 겹친 계약은 네 칸이 모두 필수다. 실패와 겹친 계약의 순서는 받은 그대로 둔다. 모르는 결과 코드도 그대로 둔다.
 */
export function toBookingApprovalResponse(raw: unknown): BookingApprovalResponse {
  const fields = requireFields(raw, '승인 결과');
  return {
    approved: requireBoolean(fields, 'approved'),
    ...optionalFields(fields, requireText, 'approvalGroupId'),
    failures: requireListOf(fields.failures, '걸린 부킹', toBookingApprovalFailure),
  };
}

function toBookingApprovalFailure(raw: unknown): BookingApprovalFailure {
  const fields = requireFields(raw, '걸린 부킹');
  return {
    bookingId: requireText(fields, 'bookingId'),
    ...optionalFields(fields, requireText, 'stopName'),
    errorCode: requireText(fields, 'errorCode'),
    message: requireText(fields, 'message'),
    conflicts: requireListOf(fields.conflicts, '겹친 계약', toApprovalConflict),
  };
}

function toApprovalConflict(raw: unknown): ApprovalConflict {
  const fields = requireFields(raw, '겹친 계약');
  return {
    contractId: requireText(fields, 'contractId'),
    contractorName: requireText(fields, 'contractorName'),
    startDate: requireText(fields, 'startDate'),
    endDate: requireText(fields, 'endDate'),
  };
}

/**
 * `noExpiry`는 필수다. 참이면 결과는 `{ noExpiry: true }`이고 `defaultHoldDays`가 와도 버린다.
 * 거짓이면 `defaultHoldDays`가 숫자로 있어야 하고, 없거나 `null`이거나 숫자가 아니면 던진다(만료 기간을 모르는 채 보여 주지 않는다).
 */
export function toBookingSetting(raw: unknown): BookingSetting {
  const fields = requireFields(raw, '기본 유지 기간');
  if (requireBoolean(fields, 'noExpiry')) return { noExpiry: true };
  return { noExpiry: false, defaultHoldDays: requireNumber(fields, 'defaultHoldDays') };
}
