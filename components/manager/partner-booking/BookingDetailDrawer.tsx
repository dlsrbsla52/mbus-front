'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Drawer from '@/components/common/Drawer';
import SkeletonBlock from '@/components/common/Skeleton';
import StopNumber from '@/components/common/StopNumber';
import { usePartnerBooking, useRevalidatePartnerBookings } from '@/hooks/manager/partner-booking/usePartnerBookings';
import { AdminPartnerBookingService } from '@/lib/api/admin/partner-booking';
import { formatKstDateTime, kstToday } from '@/lib/api/date-serializer';
import {
  ACTOR_TYPE_LABEL,
  BOOKING_ACTION_LABEL,
  BOOKING_STATUS_LABEL,
  type AdminBookingConfirmation,
  type AdminPartnerBooking,
  type AdminPartnerBookingHistory,
} from '@/lib/api/partner-model';
import { PAYMENT_PLAN_LABEL } from '@/lib/api/sales-model';
import { MAX_PROCESS_BOOKINGS, availableActions, type AnyBookingAdminAction } from '@/lib/partner-booking/actions';
import { CONFIRM_NOTE_FIELDS, confirmUpdateGroup } from '@/lib/partner-booking/confirm';
import { NO_EXPIRY_LABEL, holdExpiryText } from '@/lib/partner/hold-expiry';
import { FormError, InfoItem, QueryState, dangerButton, errorText, primaryButton, secondaryButton } from '../sales/shared';
import { Notice } from '../sales/version/VersionCompare';
import {
  BookingStatusBadge,
  CONFIRM_NOTE_LABEL,
  ConfirmEndedBadge,
  UnitPriceText,
  confirmPeriodText,
  isConfirmEnded,
} from './shared';

/** 상세에서 여는 동작. 승인·반려·가부킹 취소·되돌리기·기한 변경은 이 부킹 한 건, 확정 정보 수정은 같은 그룹을 연다. */
export type DetailAction = Extract<AnyBookingAdminAction, 'APPROVE' | 'REJECT' | 'CONFIRM' | 'CANCEL_APPROVAL' | 'EXTEND' | 'REVERT_CONFIRM'>;

const DETAIL_BUTTONS: { action: DetailAction; label: string; className: string }[] = [
  { action: 'REJECT', label: '반려', className: dangerButton },
  { action: 'CANCEL_APPROVAL', label: '가부킹 취소', className: dangerButton },
  { action: 'REVERT_CONFIRM', label: '확정 되돌리기', className: dangerButton },
  { action: 'EXTEND', label: '기한 변경', className: secondaryButton },
  { action: 'APPROVE', label: '승인', className: primaryButton },
  { action: 'CONFIRM', label: '확정', className: primaryButton },
];

/**
 * 부킹 하나의 전체 값과 이력(누가, 언제, 무엇을, 사유). 신청 정보(병원명, 개월 수, 담당자)와, 확정이면 확정 정보(부킹일, 기간,
 * 납부 방식, 계약 대상, 등급, 단가, 지역, 글자 칸)를 보인다. 상태마다 할 수 있는 동작을 이 부킹 한 건으로 열고, 확정이면
 * "확정 정보 수정"(같은 그룹의 확정을 모두 고른 채 연다)과 "글자 칸 수정"을 연다. 열리는 드로어는 이 드로어 위에 겹친다.
 * 부킹이 바뀌면 새로 그린다(`key`). 닫거나 바뀐 뒤에 온 그룹 응답은 버린다.
 */
export default function BookingDetailDrawer({
  bookingId,
  notice,
  onClose,
  onLoaded,
  onAction,
  onEditConfirm,
  onEditNotes,
}: {
  bookingId: string;
  /** 이 드로어에서 연 처리의 결과. */
  notice: ReactNode;
  onClose: () => void;
  /** 부킹을 읽을 때마다 알린다. 목록에서 고른 값을 새 값으로 덮는다. */
  onLoaded: (booking: AdminPartnerBooking) => void;
  onAction: (action: DetailAction, booking: AdminPartnerBooking) => void;
  onEditConfirm: (group: AdminPartnerBooking[]) => void;
  onEditNotes: (booking: AdminPartnerBooking) => void;
}) {
  const { data, error, mutate } = usePartnerBooking(bookingId);
  const revalidate = useRevalidatePartnerBookings();
  const [today] = useState(() => kstToday());
  const [groupLoading, setGroupLoading] = useState(false);
  const [groupError, setGroupError] = useState('');
  const [groupNotice, setGroupNotice] = useState('');
  const open = useRef(false);
  const booking = data?.booking;

  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  useEffect(() => {
    if (booking) onLoaded(booking);
  }, [booking, onLoaded]);

  const editConfirm = async (confirmation: AdminBookingConfirmation) => {
    setGroupError('');
    setGroupNotice('');
    setGroupLoading(true);
    try {
      const group = await AdminPartnerBookingService.list({
        confirmGroupId: confirmation.groupId,
        status: 'CONFIRMED',
        size: MAX_PROCESS_BOOKINGS,
      });
      if (!open.current) return;
      const targets = confirmUpdateGroup(bookingId, group.content);
      if (targets) {
        onEditConfirm(targets);
        return;
      }
      // 그사이 이 부킹이 다른 그룹으로 옮겨졌거나 확정이 아니게 됐다. 상세와 목록을 다시 읽는다.
      setGroupNotice('그사이 이 부킹의 확정 정보나 상태가 바뀌었습니다. 다시 읽은 내용을 확인한 뒤 수정하세요.');
      await revalidate();
    } catch (e) {
      if (open.current) setGroupError(errorText(e, '같은 그룹의 부킹을 불러오지 못했습니다.'));
    } finally {
      if (open.current) setGroupLoading(false);
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      title={
        data ? (
          <span className="flex flex-wrap items-center gap-2">
            {data.booking.stopName}
            <BookingStatusBadge status={data.booking.status} />
          </span>
        ) : (
          '부킹 상세'
        )
      }
      footer={
        <>
          <button type="button" onClick={onClose} className={secondaryButton}>
            닫기
          </button>
          {booking &&
            DETAIL_BUTTONS.filter(({ action }) => availableActions(booking.status).includes(action)).map(
              ({ action, label, className }) => (
                <button key={action} type="button" onClick={() => onAction(action, booking)} className={className}>
                  {label}
                </button>
              ),
            )}
          {booking?.status === 'CONFIRMED' && booking.confirmation && (
            <>
              <button type="button" onClick={() => onEditNotes(booking)} className={secondaryButton}>
                글자 칸 수정
              </button>
              <button
                type="button"
                disabled={groupLoading}
                onClick={() => booking.confirmation && void editConfirm(booking.confirmation)}
                className={primaryButton}
              >
                {groupLoading ? '불러오는 중…' : '확정 정보 수정'}
              </button>
            </>
          )}
        </>
      }
    >
      <QueryState error={error} hasData={data != null} fallback="부킹을 불러오지 못했습니다." onRetry={() => void mutate()}>
        {data ? (
          <div className="flex flex-col gap-6">
            {notice}
            <FormError message={groupError} />
            <div role="status">{groupNotice && <Notice tone="warning">{groupNotice}</Notice>}</div>
            {data.booking.confirmation && (
              <ConfirmationFacts booking={data.booking} confirmation={data.booking.confirmation} today={today} />
            )}
            <BookingFacts booking={data.booking} />
            <BookingHistory history={data.history} />
          </div>
        ) : (
          <SkeletonBlock lines={8} label="부킹 불러오는 중" />
        )}
      </QueryState>
    </Drawer>
  );
}

/** 확정 때 넣은 정보와 확정한 때의 등급·단가·지역. 같은 그룹은 한 번에 확정했거나 함께 고친 부킹이다. */
function ConfirmationFacts({
  booking,
  confirmation,
  today,
}: {
  booking: AdminPartnerBooking;
  confirmation: AdminBookingConfirmation;
  today: string;
}) {
  return (
    <section aria-labelledby="booking-confirmation" className="flex flex-col gap-3 rounded-md border border-brand-gray-200 px-4 py-3">
      <h3 id="booking-confirmation" className="text-sm font-bold text-brand-black">
        확정 정보
      </h3>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <InfoItem label="광고 기간">
          <span className="flex flex-wrap items-center gap-2">
            <span className="tabular-nums">{confirmPeriodText(confirmation)}</span>
            {booking.status === 'CONFIRMED' && isConfirmEnded(confirmation, today) && <ConfirmEndedBadge />}
          </span>
        </InfoItem>
        <InfoItem label="부킹일">
          <span className="tabular-nums">{confirmation.bookingDate}</span>
        </InfoItem>
        <InfoItem label="계약 대상">
          <span className="break-words">{confirmation.contractTargetName}</span>
        </InfoItem>
        <InfoItem label="납부 방식">{PAYMENT_PLAN_LABEL[confirmation.paymentType] ?? confirmation.paymentType}</InfoItem>
        <InfoItem label="등급(확정한 때)">{confirmation.grade}</InfoItem>
        <InfoItem label="단가(월)">
          <UnitPriceText unitPrice={confirmation.unitPrice} source={confirmation.unitPriceSource} />
        </InfoItem>
        <InfoItem label="지역(확정한 때)">{confirmation.regionName ?? '—'}</InfoItem>
        {CONFIRM_NOTE_FIELDS.map((field) => (
          <InfoItem key={field} label={CONFIRM_NOTE_LABEL[field]}>
            <span className="whitespace-pre-line break-words">{confirmation[field] ?? '—'}</span>
          </InfoItem>
        ))}
        <div className="sm:col-span-2">
          <InfoItem label="확정 그룹">
            <span className="break-all font-mono text-xs">{confirmation.groupId}</span>
          </InfoItem>
        </div>
      </dl>
    </section>
  );
}

function BookingFacts({ booking }: { booking: AdminPartnerBooking }) {
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <InfoItem label="정류장 번호">
        <StopNumber stop={{ stopId: booking.standardStopId, arsNo: booking.arsNo ?? null }} />
      </InfoItem>
      <InfoItem label="등급">{booking.salesGrade ?? '—'}</InfoItem>
      <InfoItem label="지역">{booking.regionName ?? '—'}</InfoItem>
      <InfoItem label="파트너">{booking.agencyName}</InfoItem>
      <InfoItem label="신청한 직원">{booking.requesterName}</InfoItem>
      <InfoItem label="신청일시">
        <span className="tabular-nums">{formatKstDateTime(booking.createdAt)}</span>
      </InfoItem>
      <InfoItem label="병원명">
        <span className="break-words">{booking.advertiserName || '—'}</span>
      </InfoItem>
      <InfoItem label="희망 시작일">
        <span className="tabular-nums">{booking.desiredStartDate}</span>
      </InfoItem>
      <InfoItem label="계약 개월 수">
        <span className="tabular-nums">{booking.contractMonths !== undefined ? `${booking.contractMonths}개월` : '—'}</span>
      </InfoItem>
      <InfoItem label="만료 일시">
        <span className="tabular-nums">{booking.status === 'CONFIRMED' ? '—' : holdExpiryText(booking)}</span>
      </InfoItem>
      <InfoItem label="담당자명">{booking.contactName ?? '—'}</InfoItem>
      <InfoItem label="연락처">
        <span className="tabular-nums">{booking.contactPhone ?? '—'}</span>
      </InfoItem>
      <InfoItem label="메일">
        <span className="break-all">{booking.contactEmail ?? '—'}</span>
      </InfoItem>
      <div className="sm:col-span-2">
        <InfoItem label="메모">
          <span className="whitespace-pre-line break-words">{booking.memo ?? '—'}</span>
        </InfoItem>
      </div>
      <div className="sm:col-span-2">
        <InfoItem label="처리 사유(파트너에게 보입니다)">
          <span className="whitespace-pre-line break-words">{booking.decisionReason ?? '—'}</span>
        </InfoItem>
      </div>
      <div className="sm:col-span-2">
        <InfoItem label="묶음 번호">
          <span className="break-all font-mono text-xs">{booking.bookingGroupId}</span>
        </InfoItem>
      </div>
    </dl>
  );
}

function BookingHistory({ history }: { history: AdminPartnerBookingHistory[] }) {
  return (
    <section aria-labelledby="booking-history" className="flex flex-col gap-3">
      <h3 id="booking-history" className="text-sm font-bold text-brand-black">
        이력
      </h3>
      {history.length === 0 ? (
        <p className="text-sm text-brand-gray-500">이력이 없습니다.</p>
      ) : (
        <ol className="flex flex-col divide-y divide-brand-gray-100 rounded-md border border-brand-gray-200">
          {history.map((entry, index) => (
            <li key={index} className="flex flex-col gap-1 px-3 py-2 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-brand-black">{BOOKING_ACTION_LABEL[entry.action] ?? entry.action}</span>
                <span className="text-xs tabular-nums text-brand-gray-600">{formatKstDateTime(entry.createdAt)}</span>
              </div>
              <p className="text-xs text-brand-gray-600">
                {ACTOR_TYPE_LABEL[entry.actorType] ?? entry.actorType}
                {entry.actorName && ` ${entry.actorName}`}
                {' · '}
                {entry.fromStatus && `${BOOKING_STATUS_LABEL[entry.fromStatus] ?? entry.fromStatus} → `}
                {BOOKING_STATUS_LABEL[entry.toStatus] ?? entry.toStatus}
                {entry.holdExpiresAt ? (
                  <span className="tabular-nums"> · 만료 일시 {formatKstDateTime(entry.holdExpiresAt)}</span>
                ) : (
                  entry.action === 'HOLD_CHANGED' && ` · ${NO_EXPIRY_LABEL}`
                )}
              </p>
              {entry.reason && <p className="whitespace-pre-line break-words text-brand-gray-700">{entry.reason}</p>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
