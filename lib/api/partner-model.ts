import type { MemberStatus } from './member';
import type { PaymentPlan } from './sales-model';
import {
  optionalFields,
  requireBoolean,
  requireFields,
  requireListOf,
  requireNumber,
  requireText,
  type ResponseFields,
} from './response-values';

/**
 * 부킹 상태. 설계 변경 2: 가부킹 완료(`APPROVED`) 뒤에 확정(`CONFIRMED`, 이름표 "확정")이 생긴다.
 * 확정은 정류장을 잡고 만료가 없다. 화면의 상태 색 표(`Record<BookingStatus, …>`)와 함께 이 목록과 이름표에 더한다(구현 몫).
 */
export const BOOKING_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED', 'COMPLETED'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/**
 * 이력의 동작. `HOLD_CHANGED`(기한 변경)와 `CONFIRM_UPDATED`(확정 정보 수정)는 상태를 바꾸지 않는다.
 * 확정(`CONFIRMED`)은 가부킹 완료 → 확정, 확정 되돌리기(`CONFIRM_REVERTED`)는 확정 → 가부킹 완료다.
 * 승인 정보 수정(`APPROVAL_UPDATED`)은 없어졌다(날짜와 계약 대상이 승인이 아니라 확정에 붙는다). 확정의 글자 칸 수정은 이력을 남기지 않는다.
 */
export const BOOKING_ACTIONS = [
  'REQUESTED',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
  'HOLD_CHANGED',
  'APPROVAL_CANCELLED',
  'CONFIRMED',
  'CONFIRM_UPDATED',
  'CONFIRM_REVERTED',
  'EXPIRED',
  'COMPLETED',
] as const;
export type BookingAction = (typeof BOOKING_ACTIONS)[number];

export type ActorType = 'PARTNER' | 'ADMIN' | 'SYSTEM';
/**
 * 정류장 상태. 설계 변경 2: 파트너는 전 지역을 팔 수 있어 구역 밖(`OUT_OF_ZONE`)이 없어진다.
 * 화면의 상태 색 표가 아직 이 값을 써서 남겨 두었다. 화면과 함께 타입과 이름표에서 뺀다(구현 몫).
 */
export type StopState = 'AVAILABLE' | 'BOOKED' | 'OURS' | 'OUT_OF_ZONE';
/**
 * @deprecated 설계 변경 2에서 관리자 부킹의 구역 판정(`zoneJudgement`)이 없어진다. 목록에는 지역 이름(`regionName`)을 보인다.
 * 화면(`components/manager/partner-booking/shared.tsx`)이 아직 쓴다. 화면과 함께 지운다.
 */
export type ZoneJudgement = 'ALLOWED' | 'OTHER_ZONE' | 'NO_ZONE' | 'UNKNOWN_REGION';
export type SalesGrade = 'SSA' | 'SA' | 'A' | 'B';

/** 확정 줄의 단가를 어디서 가져왔는지. 관리자가 넣은 값(`MANUAL`), 정류장 예외 단가(`STOP`), 등급별 단가(`GRADE`). */
export type UnitPriceSource = 'MANUAL' | 'STOP' | 'GRADE';

/** 화면은 모두 이 이름표를 쓴다. `PENDING`은 가부킹 신청, `APPROVED`는 가부킹 완료다. 회원 예약의 이름표와는 따로다. */
export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  PENDING: '가부킹 신청',
  APPROVED: '가부킹 완료',
  REJECTED: '반려',
  CANCELLED: '취소',
  EXPIRED: '기한 지남',
  COMPLETED: '계약 완료',
};

export const BOOKING_ACTION_LABEL: Record<BookingAction, string> = {
  REQUESTED: '신청',
  APPROVED: '승인',
  REJECTED: '반려',
  CANCELLED: '신청 취소',
  HOLD_CHANGED: '기한 변경',
  APPROVAL_CANCELLED: '가부킹 취소',
  CONFIRMED: '확정',
  CONFIRM_UPDATED: '확정 정보 수정',
  CONFIRM_REVERTED: '확정 되돌리기',
  EXPIRED: '기한 지남',
  COMPLETED: '계약 완료',
};

export const ACTOR_TYPE_LABEL: Record<ActorType, string> = {
  PARTNER: '파트너',
  ADMIN: '관리자',
  SYSTEM: '자동',
};

export const STOP_STATE_LABEL: Record<StopState, string> = {
  AVAILABLE: '부킹 가능',
  BOOKED: '부킹됨',
  OURS: '우리 부킹',
  OUT_OF_ZONE: '구역 밖',
};

export const UNIT_PRICE_SOURCE_LABEL: Record<UnitPriceSource, string> = {
  MANUAL: '직접 입력',
  STOP: '정류장 예외 단가',
  GRADE: '등급별 단가',
};

/** @deprecated `ZoneJudgement`와 함께 지운다. */
export const ZONE_JUDGEMENT_LABEL: Record<ZoneJudgement, string> = {
  ALLOWED: '허용',
  OTHER_ZONE: '다른 구역',
  NO_ZONE: '구역 없음',
  UNKNOWN_REGION: '지역 확인 전',
};

// ── 파트너 응답

/** 신청할 때 파트너가 넣는 담당자. 개인정보라 자기 회사와 관리자에게만 보인다. */
export interface PartnerContact {
  contactName: string;
  contactPhone: string;
  contactEmail: string;
}

export interface PartnerMe {
  memberId: string;
  loginId: string;
  memberName: string;
  agencyId: string;
  agencyName: string;
  bookingLimit: number;
  bookingCount: number;
  /** 로그인한 직원이 마지막 신청에 쓴 담당자. 신청 팝업을 채운다. 신청한 적이 없으면 없고, 동료의 것은 오지 않는다. */
  lastContact?: PartnerContact;
}

export interface PartnerStopBooking {
  bookingId: string;
  status: BookingStatus;
  /** 없으면 만료 없음이다. */
  holdExpiresAt?: string;
}

export interface PartnerStop {
  stopId: string;
  standardStopId: string;
  arsNo?: string;
  stopName: string;
  state: StopState;
  ourBooking?: PartnerStopBooking;
}

export interface BookingBoardStop {
  stopId: string;
  arsNo?: string;
  stopName: string;
  ours: boolean;
}

export interface PartnerBookingCreateResult {
  stopId: string;
  success: boolean;
  bookingId?: string;
  holdExpiresAt?: string;
  errorCode?: string;
  message?: string;
}

export interface PartnerBookingCreateResponse {
  bookingGroupId?: string;
  successCount: number;
  failureCount: number;
  results: PartnerBookingCreateResult[];
}

/**
 * @deprecated 설계 변경 2에서 기간과 계약 대상은 승인이 아니라 확정에 붙는다(`BookingConfirmation`). 응답 변환은 이 칸을 만들지 않는다.
 * 화면이 아직 쓰므로 타입만 남겨 둔다. 화면과 함께 지운다.
 */
export interface BookingApproval {
  /** 승인 그룹. 한 번에 승인한 부킹이 같은 값을 갖는다. */
  groupId: string;
  contractStartDate: string;
  contractEndDate: string;
  contractTargetName: string;
}

/** @deprecated `BookingApproval`과 함께 지운다. 관리자용은 `AdminBookingConfirmation`이다. */
export interface AdminBookingApproval extends BookingApproval {
  contractTargetId: string;
}

/**
 * 확정 정보(파트너용). 서버는 `CONFIRMED`일 때만 준다. 날짜는 `YYYY-MM-DD`이고 종료일도 포함한다.
 * 파트너에게는 기간과 계약 대상의 이름만 보인다(단가, 등급, 계약 대상 ID와 주소는 없다).
 */
export interface BookingConfirmation {
  contractStartDate: string;
  contractEndDate: string;
  contractTargetName: string;
}

/**
 * 확정 정보(관리자용). 확정 그룹의 값(그룹, 계약 대상, 부킹일, 기간, 납부 방식)과 그 부킹 줄의 값(확정한 때의 등급, 단가와 출처, 지역,
 * 글자 칸 넷)이다. 날짜는 `YYYY-MM-DD`. 단가는 원 단위 숫자다(BigDecimal이라 글자로 와도 숫자로 읽는다).
 */
export interface AdminBookingConfirmation extends BookingConfirmation {
  /** 확정 그룹. 한 번에 확정한 부킹이 같은 값을 갖는다. 확정 정보를 고치면 새 그룹이 된다. */
  groupId: string;
  contractTargetId: string;
  bookingDate: string;
  paymentType: PaymentPlan;
  grade: SalesGrade;
  unitPrice: number;
  unitPriceSource: UnitPriceSource;
  regionName?: string;
  /** 시안. */
  creativeNote?: string;
  /** 관리보고일자. */
  reportNote?: string;
  /** 교체. */
  replacementNote?: string;
  /** 비고. */
  note?: string;
}

export interface PartnerBooking {
  bookingId: string;
  bookingGroupId: string;
  stopId: string;
  arsNo?: string;
  stopName: string;
  status: BookingStatus;
  desiredStartDate: string;
  /**
   * 병원명. 설계 변경 2부터 신청에 필수라 응답에 늘 있고 응답 변환이 필수로 확인한다.
   * 지금 변환 본문이 선택으로 읽어 타입은 선택으로 두었다. 구현할 때 필수 타입으로 바꾼다.
   */
  advertiserName?: string;
  /** 계약 개월 수(1~60). 신청 정보가 없는 부킹(설계 변경 2 전)에는 없다. 담당자 셋도 같다. */
  contractMonths?: number;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
  memo?: string;
  requesterName: string;
  createdAt: string;
  /** 가부킹 신청·완료에서 없으면 만료 없음이다(`lib/partner/hold-expiry.ts`). 확정에는 만료가 없다. */
  holdExpiresAt?: string;
  /** 마지막 승인·반려·가부킹 취소·확정 되돌리기의 사유. */
  decisionReason?: string;
  /** @deprecated 응답 변환은 만들지 않는다. 화면이 `confirmation`으로 바뀌면 지운다. */
  approval?: BookingApproval;
  /** 확정(`CONFIRMED`)일 때만 있다. */
  confirmation?: BookingConfirmation;
}

export interface PartnerBookingHistory {
  action: BookingAction;
  reason?: string;
  holdExpiresAt?: string;
  actorType: ActorType;
  createdAt: string;
}

export interface PartnerBookingDetail {
  booking: PartnerBooking;
  history: PartnerBookingHistory[];
}

// ── 관리자 응답

export interface AdminPartnerBooking extends PartnerBooking {
  agencyId: string;
  agencyName: string;
  requesterId: string;
  standardStopId: string;
  xCrd?: string;
  yCrd?: string;
  salesGrade?: SalesGrade;
  /** 정류장의 지역 이름. 목록에서 구역 판정 대신 보인다. 지역 데이터가 들어오기 전에는 없다. */
  regionName?: string;
  /** @deprecated 응답 변환은 만들지 않고, 없어도 던지지 않는다. 화면이 아직 써서 남겨 두었다. 화면과 함께 지운다. */
  zoneJudgement: ZoneJudgement;
  /** @deprecated 응답 변환은 만들지 않는다. 화면이 `confirmation`으로 바뀌면 지운다. */
  approval?: AdminBookingApproval;
  /** 확정(`CONFIRMED`)일 때만 있다. */
  confirmation?: AdminBookingConfirmation;
}

export interface AdminPartnerBookingHistory {
  action: BookingAction;
  fromStatus?: BookingStatus;
  toStatus: BookingStatus;
  reason?: string;
  holdExpiresAt?: string;
  actorType: ActorType;
  actorId?: string;
  actorName?: string;
  createdAt: string;
}

export interface AdminPartnerBookingDetail {
  booking: AdminPartnerBooking;
  history: AdminPartnerBookingHistory[];
}

export interface BookingProcessResult {
  bookingId: string;
  success: boolean;
  errorCode?: string;
  message?: string;
}

export interface BookingProcessResponse {
  successCount: number;
  failureCount: number;
  results: BookingProcessResult[];
}

export interface PartnerAccount {
  memberId: string;
  loginId: string;
  memberName: string;
  email: string;
  phoneNumber: string;
  status: MemberStatus;
  passwordChangeRequired: boolean;
  createdAt: string;
}

// ── 요청

export interface PartnerStopListParams {
  keyword?: string;
  startDate: string;
  /** 계약 개월 수(1~60). 있으면 `[시작일, 시작일 + 개월 수)`와 겹치는 계약으로 상태를 정하고, 없으면 지금 규칙(시작일 뒤에 끝나는 계약)이다. */
  contractMonths?: number;
  page?: number;
  size?: number;
}

/**
 * 정류장 한 곳 확인(`GET /api/v1/partner/stops/check`). `code`는 9자리 정류장 ID나 4·5자리 정류장 번호이고 서버가 정확히 맞춰 본다.
 * 번호 하나에 정류장이 여럿이면 모두 온다. 없거나 등급이 없으면 빈 목록이다. 상태 규칙은 정류장 찾기와 같다.
 */
export interface PartnerStopCheckParams {
  code: string;
  startDate: string;
  contractMonths?: number;
}

export interface BookingBoardParams {
  keyword?: string;
  page?: number;
  size?: number;
}

export interface PartnerBookingListParams {
  keyword?: string;
  status?: BookingStatus;
  page?: number;
  size?: number;
}

/** 신청. 고른 정류장 모두가 병원명, 개월 수, 시작일, 담당자를 같이 쓴다. 글자는 앞뒤 공백을 뺀 값이다. */
export interface PartnerBookingCreateInput extends PartnerContact {
  stopIds: string[];
  desiredStartDate: string;
  /** 병원명(1~100자). */
  advertiserName: string;
  /** 계약 개월 수(1~60). */
  contractMonths: number;
  memo?: string;
}

export interface AdminPartnerBookingListParams {
  status?: BookingStatus;
  agencyId?: string;
  bookingGroupId?: string;
  /** @deprecated 확정 그룹(`confirmGroupId`)으로 바뀐다. 화면이 아직 써서 남겨 두었다. 키와 서비스는 보지 않는다. */
  approvalGroupId?: string;
  /** 확정 그룹. "같은 그룹 고르기"에 쓴다. 서버는 `CONFIRMED`만 거른다(되돌린 부킹에는 옛 그룹이 남아 있다). */
  confirmGroupId?: string;
  /** 참이면 확정 그룹의 종료일이 오늘보다 앞인 확정(`CONFIRMED`)만. */
  endedOnly?: boolean;
  keyword?: string;
  createdFrom?: string;
  createdTo?: string;
  page?: number;
  size?: number;
}

export interface PartnerAccountCreateInput {
  loginId: string;
  password: string;
  email: string;
  phoneNumber: string;
  memberName: string;
}

// ── 응답 변환 (규칙은 `response-values.ts`)

function toPartnerStopBooking(raw: unknown): PartnerStopBooking {
  const fields = requireFields(raw, '우리 부킹');
  return {
    bookingId: requireText(fields, 'bookingId'),
    status: requireText(fields, 'status'),
    ...optionalFields(fields, requireText, 'holdExpiresAt'),
  };
}

/**
 * 파트너와 관리자의 부킹이 함께 쓰는 칸. `confirmation`은 파트너와 관리자의 칸이 달라 따로 읽는다.
 * 설계 변경 2: `advertiserName`은 필수, `contractMonths`(숫자)와 담당자 셋(글자)은 선택이다. `approval`은 읽지 않는다.
 */
function toBookingFields(fields: ResponseFields): Omit<PartnerBooking, 'approval' | 'confirmation'> {
  return {
    bookingId: requireText(fields, 'bookingId'),
    bookingGroupId: requireText(fields, 'bookingGroupId'),
    stopId: requireText(fields, 'stopId'),
    stopName: requireText(fields, 'stopName'),
    status: requireText(fields, 'status'),
    desiredStartDate: requireText(fields, 'desiredStartDate'),
    requesterName: requireText(fields, 'requesterName'),
    createdAt: requireText(fields, 'createdAt'),
    ...optionalFields(fields, requireText, 'arsNo', 'advertiserName', 'memo', 'holdExpiresAt', 'decisionReason'),
  };
}

function toBookingApproval(raw: unknown): BookingApproval {
  const fields = requireFields(raw, '승인 정보');
  return {
    groupId: requireText(fields, 'groupId'),
    contractStartDate: requireText(fields, 'contractStartDate'),
    contractEndDate: requireText(fields, 'contractEndDate'),
    contractTargetName: requireText(fields, 'contractTargetName'),
  };
}

function toAdminBookingApproval(raw: unknown): AdminBookingApproval {
  return { ...toBookingApproval(raw), contractTargetId: requireText(requireFields(raw, '승인 정보'), 'contractTargetId') };
}

function toPartnerBookingCreateResult(raw: unknown): PartnerBookingCreateResult {
  const fields = requireFields(raw, '정류장별 신청 결과');
  return {
    stopId: requireText(fields, 'stopId'),
    success: requireBoolean(fields, 'success'),
    ...optionalFields(fields, requireText, 'bookingId', 'holdExpiresAt', 'errorCode', 'message'),
  };
}

function toPartnerBookingHistory(raw: unknown): PartnerBookingHistory {
  const fields = requireFields(raw, '부킹 이력');
  return {
    action: requireText(fields, 'action'),
    actorType: requireText(fields, 'actorType'),
    createdAt: requireText(fields, 'createdAt'),
    ...optionalFields(fields, requireText, 'reason', 'holdExpiresAt'),
  };
}

function toAdminPartnerBookingHistory(raw: unknown): AdminPartnerBookingHistory {
  const fields = requireFields(raw, '부킹 이력');
  return {
    ...toPartnerBookingHistory(raw),
    toStatus: requireText(fields, 'toStatus'),
    ...optionalFields(fields, requireText<BookingStatus>, 'fromStatus'),
    ...optionalFields(fields, requireText, 'actorId', 'actorName'),
  };
}

function toBookingProcessResult(raw: unknown): BookingProcessResult {
  const fields = requireFields(raw, '부킹별 처리 결과');
  return {
    bookingId: requireText(fields, 'bookingId'),
    success: requireBoolean(fields, 'success'),
    ...optionalFields(fields, requireText, 'errorCode', 'message'),
  };
}

/**
 * `bookingLimit`·`bookingCount`는 0도 받는다. 숫자가 아니면 던진다.
 * `lastContact`는 선택이고(없거나 `null`이면 칸이 없다), 있으면 `contactName`·`contactPhone`·`contactEmail`이 모두 필수 글자다.
 * 그 밖의 칸(동료의 담당자, 회원 ID 등)은 와도 버린다.
 */
export function toPartnerMe(raw: unknown): PartnerMe {
  const fields = requireFields(raw, '내 정보');
  return {
    memberId: requireText(fields, 'memberId'),
    loginId: requireText(fields, 'loginId'),
    memberName: requireText(fields, 'memberName'),
    agencyId: requireText(fields, 'agencyId'),
    agencyName: requireText(fields, 'agencyName'),
    bookingLimit: requireNumber(fields, 'bookingLimit'),
    bookingCount: requireNumber(fields, 'bookingCount'),
  };
}

/**
 * `ourBooking`이 있으면 그 안의 `bookingId`·`status`는 필수이고 `holdExpiresAt`은 선택이다(없으면 만료 없음).
 * 만료 없는 우리 부킹이 하나 있어도 목록 전체가 실패하면 안 된다. `OURS`인데 `ourBooking`이 없어도 던지지 않는다.
 */
export function toPartnerStop(raw: unknown): PartnerStop {
  const fields = requireFields(raw, '정류장');
  return {
    stopId: requireText(fields, 'stopId'),
    standardStopId: requireText(fields, 'standardStopId'),
    stopName: requireText(fields, 'stopName'),
    state: requireText(fields, 'state'),
    ...optionalFields(fields, requireText, 'arsNo'),
    ...optionalFields(fields, (stop, key) => toPartnerStopBooking(stop[key]), 'ourBooking'),
  };
}

/** 네 칸만 남긴다. 서버가 회사 이름이나 부킹 ID를 잘못 보내도 결과에 없어야 한다. `ours`가 boolean이 아니면 던진다. */
export function toBookingBoardStop(raw: unknown): BookingBoardStop {
  const fields = requireFields(raw, '정류장');
  return {
    stopId: requireText(fields, 'stopId'),
    stopName: requireText(fields, 'stopName'),
    ours: requireBoolean(fields, 'ours'),
    ...optionalFields(fields, requireText, 'arsNo'),
  };
}

/** `bookingGroupId`는 없을 수 있다(모든 정류장이 실패). `results` 순서는 그대로 둔다. */
export function toPartnerBookingCreateResponse(raw: unknown): PartnerBookingCreateResponse {
  const fields = requireFields(raw, '신청 결과');
  return {
    successCount: requireNumber(fields, 'successCount'),
    failureCount: requireNumber(fields, 'failureCount'),
    results: requireListOf(fields.results, '신청 결과', toPartnerBookingCreateResult),
    ...optionalFields(fields, requireText, 'bookingGroupId'),
  };
}

/**
 * 관리자용 칸(회사, 좌표, 등급, 지역, 구역 판정)이 섞여 와도 버린다. `approval`은 와도 버린다(설계 변경 2).
 * `confirmation`은 선택이고, 있으면 세 칸(`contractStartDate`, `contractEndDate`, `contractTargetName`)이 필수다.
 * 상태와 상관없이 오면 옮긴다. 관리자용 확정 칸(그룹, 계약 대상 ID, 부킹일, 납부 방식, 등급, 단가, 지역, 글자 칸)은 와도 버린다.
 */
export function toPartnerBooking(raw: unknown): PartnerBooking {
  const fields = requireFields(raw, '부킹');
  return {
    ...toBookingFields(fields),
    ...optionalFields(fields, (booking, key) => toBookingApproval(booking[key]), 'approval'),
  };
}

/** `booking`과 `history`가 모두 있어야 한다. 이력 순서는 그대로 둔다. `actorId`·`actorName`이 와도 버린다. */
export function toPartnerBookingDetail(raw: unknown): PartnerBookingDetail {
  const fields = requireFields(raw, '부킹 상세');
  return {
    booking: toPartnerBooking(fields.booking),
    history: requireListOf(fields.history, '부킹 이력', toPartnerBookingHistory),
  };
}

/**
 * `PartnerBooking`의 규칙에 관리자 칸을 더한다. 좌표, 등급, 지역 이름(`regionName`)은 선택이다.
 * 설계 변경 2: `zoneJudgement`와 `approval`은 읽지 않는다(없어도 던지지 않고, 와도 버린다).
 * `confirmation`은 선택이고, 있으면 `groupId`, `contractTargetId`, `contractTargetName`, `bookingDate`, `contractStartDate`,
 * `contractEndDate`, `paymentType`, `grade`, `unitPriceSource`(글자)와 `unitPrice`(숫자 또는 숫자 글자)가 필수,
 * `regionName`, `creativeNote`, `reportNote`, `replacementNote`, `note`는 선택이다. 계약 대상의 사업자등록번호, 주소, 메모는 와도 버린다.
 */
export function toAdminPartnerBooking(raw: unknown): AdminPartnerBooking {
  const fields = requireFields(raw, '부킹');
  return {
    ...toBookingFields(fields),
    agencyId: requireText(fields, 'agencyId'),
    agencyName: requireText(fields, 'agencyName'),
    requesterId: requireText(fields, 'requesterId'),
    standardStopId: requireText(fields, 'standardStopId'),
    zoneJudgement: requireText(fields, 'zoneJudgement'),
    ...optionalFields(fields, requireText, 'xCrd', 'yCrd'),
    ...optionalFields(fields, requireText<SalesGrade>, 'salesGrade'),
    ...optionalFields(fields, (booking, key) => toAdminBookingApproval(booking[key]), 'approval'),
  };
}

/** 신청 이력에는 `fromStatus`가 없고, 자동 만료에는 `actorId`·`actorName`이 없다. 둘 다 정상이다. */
export function toAdminPartnerBookingDetail(raw: unknown): AdminPartnerBookingDetail {
  const fields = requireFields(raw, '부킹 상세');
  return {
    booking: toAdminPartnerBooking(fields.booking),
    history: requireListOf(fields.history, '부킹 이력', toAdminPartnerBookingHistory),
  };
}

/** `results`가 없으면 던진다. 건별 `errorCode`·`message`는 선택이다. */
export function toBookingProcessResponse(raw: unknown): BookingProcessResponse {
  const fields = requireFields(raw, '처리 결과');
  return {
    successCount: requireNumber(fields, 'successCount'),
    failureCount: requireNumber(fields, 'failureCount'),
    results: requireListOf(fields.results, '처리 결과', toBookingProcessResult),
  };
}

/** `passwordChangeRequired`가 없으면 던진다. 비밀번호 같은 다른 칸이 와도 버린다. */
export function toPartnerAccount(raw: unknown): PartnerAccount {
  const fields = requireFields(raw, '파트너 계정');
  return {
    memberId: requireText(fields, 'memberId'),
    loginId: requireText(fields, 'loginId'),
    memberName: requireText(fields, 'memberName'),
    email: requireText(fields, 'email'),
    phoneNumber: requireText(fields, 'phoneNumber'),
    status: requireText(fields, 'status'),
    passwordChangeRequired: requireBoolean(fields, 'passwordChangeRequired'),
    createdAt: requireText(fields, 'createdAt'),
  };
}
