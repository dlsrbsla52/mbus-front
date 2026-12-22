import type { MemberStatus } from './member';
import {
  optionalFields,
  requireBoolean,
  requireFields,
  requireListOf,
  requireNumber,
  requireText,
  type ResponseFields,
} from './response-values';

export const BOOKING_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED', 'COMPLETED'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/**
 * 이력의 동작. `HOLD_CHANGED`(기한 변경)와 `APPROVAL_UPDATED`(승인 정보 수정)는 상태를 바꾸지 않는다.
 * 기한 변경은 전에 `EXTENDED`였다(배포 전이라 남은 데이터가 없다).
 */
export const BOOKING_ACTIONS = [
  'REQUESTED', 'APPROVED', 'REJECTED', 'CANCELLED', 'HOLD_CHANGED', 'APPROVAL_UPDATED', 'APPROVAL_CANCELLED', 'EXPIRED', 'COMPLETED',
] as const;
export type BookingAction = (typeof BOOKING_ACTIONS)[number];

export type ActorType = 'PARTNER' | 'ADMIN' | 'SYSTEM';
export type StopState = 'AVAILABLE' | 'BOOKED' | 'OURS' | 'OUT_OF_ZONE';
export type ZoneJudgement = 'ALLOWED' | 'OTHER_ZONE' | 'NO_ZONE' | 'UNKNOWN_REGION';
export type SalesGrade = 'SSA' | 'SA' | 'A' | 'B';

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
  APPROVAL_UPDATED: '승인 정보 수정',
  APPROVAL_CANCELLED: '가부킹 취소',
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

export const ZONE_JUDGEMENT_LABEL: Record<ZoneJudgement, string> = {
  ALLOWED: '허용',
  OTHER_ZONE: '다른 구역',
  NO_ZONE: '구역 없음',
  UNKNOWN_REGION: '지역 확인 전',
};

// ── 파트너 응답

export interface PartnerMe {
  memberId: string;
  loginId: string;
  memberName: string;
  agencyId: string;
  agencyName: string;
  bookingLimit: number;
  bookingCount: number;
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
 * 가부킹 완료 때 관리자가 넣은 계약 정보. 서버는 `APPROVED`일 때만 준다.
 * 날짜는 `YYYY-MM-DD`이고 종료일도 포함한다. 파트너에게는 계약 대상의 이름만 보인다.
 */
export interface BookingApproval {
  /** 승인 그룹. 한 번에 승인한 부킹이 같은 값을 갖는다. */
  groupId: string;
  contractStartDate: string;
  contractEndDate: string;
  contractTargetName: string;
}

/** 관리자에게는 계약 대상 ID도 온다. */
export interface AdminBookingApproval extends BookingApproval {
  contractTargetId: string;
}

export interface PartnerBooking {
  bookingId: string;
  bookingGroupId: string;
  stopId: string;
  arsNo?: string;
  stopName: string;
  status: BookingStatus;
  desiredStartDate: string;
  advertiserName?: string;
  memo?: string;
  requesterName: string;
  createdAt: string;
  /** 가부킹 신청·완료에서 없으면 만료 없음이다(`lib/partner/hold-expiry.ts`). */
  holdExpiresAt?: string;
  decisionReason?: string;
  approval?: BookingApproval;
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
  zoneJudgement: ZoneJudgement;
  approval?: AdminBookingApproval;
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
  page?: number;
  size?: number;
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

export interface PartnerBookingCreateInput {
  stopIds: string[];
  desiredStartDate: string;
  advertiserName?: string;
  memo?: string;
}

export interface AdminPartnerBookingListParams {
  status?: BookingStatus;
  agencyId?: string;
  bookingGroupId?: string;
  /** 승인 그룹. "같은 그룹 고르기"에 쓴다. */
  approvalGroupId?: string;
  /** 참이면 승인한 종료일이 지난 가부킹 완료만. */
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

/** 파트너와 관리자의 부킹이 함께 쓰는 칸. `approval`은 계약 대상 칸이 서로 달라 따로 읽는다. */
function toBookingFields(fields: ResponseFields): Omit<PartnerBooking, 'approval'> {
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

/** `bookingLimit`·`bookingCount`는 0도 받는다. 숫자가 아니면 던진다. */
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

/** `bookingGroupId`는 없을 수 있다(모두 구역 밖이거나 등급 없음). `results` 순서는 그대로 둔다. */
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
 * 관리자용 칸(회사, 구역 판정, 좌표)이 섞여 와도 버린다.
 * `approval`은 선택이고, 있으면 네 칸(`groupId`, `contractStartDate`, `contractEndDate`, `contractTargetName`)이 필수다.
 * 상태와 상관없이 오면 옮긴다. 계약 대상의 다른 칸(`contractTargetId`, 사업자등록번호, 주소, 메모)은 와도 버린다.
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
 * `PartnerBooking`의 규칙에 관리자 칸을 더한다. `zoneJudgement`는 필수, 좌표와 등급은 선택이다.
 * `approval`에는 `contractTargetId`도 필수다. 사업자등록번호, 주소, 메모는 와도 버린다.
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
