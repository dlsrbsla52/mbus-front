import { optionalFields, requireBoolean, requireFields, requireListOf, requireNumber, requireText } from './response-values';

// ── 요청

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

/** 기본 유지 기간. 신청과 승인 때 읽는다. `noExpiry`가 참이면 만료 없음, 아니면 `defaultHoldDays`일(1~365). 바꿔도 이미 있는 부킹은 그대로다. */
export interface BookingSetting {
  noExpiry: boolean;
  defaultHoldDays?: number;
}

/** 설정 저장 요청. 규칙은 `HoldChangeInput`과 같다: 만료 없음이면 일수를 보내지 않고, 아니면 반드시 보낸다. */
export type BookingSettingInput = BookingSetting;

// ── 응답 변환 (규칙은 `response-values.ts`)

/**
 * 확정·미리 확인·확정 정보 수정 결과의 걸린 부킹(`toBookingConfirmResponse`가 쓴다). `bookingId`·`errorCode`·`message`와
 * `conflicts` 목록이 필수다. 겹친 계약은 네 칸이 모두 필수이고 받은 순서대로 둔다. 모르는 결과 코드도 그대로 둔다.
 */
export function toBookingApprovalFailure(raw: unknown): BookingApprovalFailure {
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
