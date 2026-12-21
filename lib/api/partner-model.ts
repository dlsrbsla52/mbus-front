import type { MemberStatus } from './member';
import { notImplemented } from '../not-implemented';

export const BOOKING_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED', 'COMPLETED'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const BOOKING_ACTIONS = [
  'REQUESTED', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXTENDED', 'APPROVAL_CANCELLED', 'EXPIRED', 'COMPLETED',
] as const;
export type BookingAction = (typeof BOOKING_ACTIONS)[number];

export type ActorType = 'PARTNER' | 'ADMIN' | 'SYSTEM';
export type StopState = 'AVAILABLE' | 'BOOKED' | 'OURS' | 'OUT_OF_ZONE';
export type ZoneJudgement = 'ALLOWED' | 'OTHER_ZONE' | 'NO_ZONE' | 'UNKNOWN_REGION';
export type SalesGrade = 'SSA' | 'SA' | 'A' | 'B';

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  PENDING: '승인 대기',
  APPROVED: '부킹 확정',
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
  EXTENDED: '기한 연장',
  APPROVAL_CANCELLED: '확정 취소',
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
  holdExpiresAt: string;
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
  holdExpiresAt?: string;
  decisionReason?: string;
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

// ── 응답 변환 (규칙은 3.0)

/** `bookingLimit`·`bookingCount`는 0도 받는다. 숫자가 아니면 던진다. */
export function toPartnerMe(raw: unknown): PartnerMe {
  return notImplemented(raw);
}

/** `ourBooking`이 있으면 그 안의 세 칸도 필수다. `OURS`인데 `ourBooking`이 없어도 던지지 않는다. */
export function toPartnerStop(raw: unknown): PartnerStop {
  return notImplemented(raw);
}

/** 네 칸만 남긴다. 서버가 회사 이름이나 부킹 ID를 잘못 보내도 결과에 없어야 한다. `ours`가 boolean이 아니면 던진다. */
export function toBookingBoardStop(raw: unknown): BookingBoardStop {
  return notImplemented(raw);
}

/** `bookingGroupId`는 없을 수 있다(모두 구역 밖이거나 등급 없음). `results` 순서는 그대로 둔다. */
export function toPartnerBookingCreateResponse(raw: unknown): PartnerBookingCreateResponse {
  return notImplemented(raw);
}

/** 관리자용 칸(회사, 구역 판정, 좌표)이 섞여 와도 버린다. */
export function toPartnerBooking(raw: unknown): PartnerBooking {
  return notImplemented(raw);
}

/** `booking`과 `history`가 모두 있어야 한다. 이력 순서는 그대로 둔다. `actorId`·`actorName`이 와도 버린다. */
export function toPartnerBookingDetail(raw: unknown): PartnerBookingDetail {
  return notImplemented(raw);
}

/** `PartnerBooking`의 규칙에 관리자 칸을 더한다. `zoneJudgement`는 필수, 좌표와 등급은 선택이다. */
export function toAdminPartnerBooking(raw: unknown): AdminPartnerBooking {
  return notImplemented(raw);
}

/** 신청 이력에는 `fromStatus`가 없고, 자동 만료에는 `actorId`·`actorName`이 없다. 둘 다 정상이다. */
export function toAdminPartnerBookingDetail(raw: unknown): AdminPartnerBookingDetail {
  return notImplemented(raw);
}

/** `results`가 없으면 던진다. 건별 `errorCode`·`message`는 선택이다. */
export function toBookingProcessResponse(raw: unknown): BookingProcessResponse {
  return notImplemented(raw);
}

/** `passwordChangeRequired`가 없으면 던진다. 비밀번호 같은 다른 칸이 와도 버린다. */
export function toPartnerAccount(raw: unknown): PartnerAccount {
  return notImplemented(raw);
}
