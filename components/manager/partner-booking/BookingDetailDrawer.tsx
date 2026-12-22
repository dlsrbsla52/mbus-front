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
  type AdminBookingApproval,
  type AdminPartnerBooking,
  type AdminPartnerBookingHistory,
} from '@/lib/api/partner-model';
import { MAX_PROCESS_BOOKINGS, availableActions } from '@/lib/partner-booking/actions';
import { approvalUpdateGroup } from '@/lib/partner-booking/approval';
import { NO_EXPIRY_LABEL, holdExpiryText } from '@/lib/partner/hold-expiry';
import { FormError, InfoItem, QueryState, errorText, primaryButton, secondaryButton } from '../sales/shared';
import { Notice } from '../sales/version/VersionCompare';
import { ApprovalEndedBadge, BookingStatusBadge, ZoneJudgementView, approvalPeriodText, isApprovalEnded } from './shared';

/**
 * 부킹 하나의 전체 값과 이력(누가, 언제, 무엇을, 사유). 가부킹 완료면 기간과 계약 대상을 보이고 "승인 정보 수정"(같은 그룹의
 * 가부킹 완료를 모두 고른 채 연다)을, 가부킹 신청·완료면 "기한 변경"을 연다. 열리는 드로어는 이 드로어 위에 겹친다.
 * 부킹이 바뀌면 새로 그린다(`key`). 닫거나 바뀐 뒤에 온 그룹 응답은 버린다.
 */
export default function BookingDetailDrawer({
  bookingId,
  notice,
  onClose,
  onLoaded,
  onEditApproval,
  onChangeHold,
}: {
  bookingId: string;
  /** 이 드로어에서 연 처리의 결과. */
  notice: ReactNode;
  onClose: () => void;
  /** 부킹을 읽을 때마다 알린다. 목록에서 고른 값을 새 값으로 덮는다. */
  onLoaded: (booking: AdminPartnerBooking) => void;
  onEditApproval: (group: AdminPartnerBooking[]) => void;
  onChangeHold: (booking: AdminPartnerBooking) => void;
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

  const editApproval = async (approval: AdminBookingApproval) => {
    setGroupError('');
    setGroupNotice('');
    setGroupLoading(true);
    try {
      const group = await AdminPartnerBookingService.list({
        approvalGroupId: approval.groupId,
        status: 'APPROVED',
        size: MAX_PROCESS_BOOKINGS,
      });
      if (!open.current) return;
      const targets = approvalUpdateGroup(bookingId, group.content);
      if (targets) {
        onEditApproval(targets);
        return;
      }
      // 그사이 이 부킹이 다른 그룹으로 옮겨졌거나 가부킹 완료가 아니게 됐다. 상세와 목록을 다시 읽는다.
      setGroupNotice('그사이 이 부킹의 승인 정보나 상태가 바뀌었습니다. 다시 읽은 내용을 확인한 뒤 수정하세요.');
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
          {booking && availableActions(booking.status).includes('EXTEND') && (
            <button type="button" onClick={() => onChangeHold(booking)} className={secondaryButton}>
              기한 변경
            </button>
          )}
          {booking?.status === 'APPROVED' && booking.approval && (
            <button
              type="button"
              disabled={groupLoading}
              onClick={() => booking.approval && void editApproval(booking.approval)}
              className={primaryButton}
            >
              {groupLoading ? '불러오는 중…' : '승인 정보 수정'}
            </button>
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
            {data.booking.approval && <ApprovalFacts booking={data.booking} approval={data.booking.approval} today={today} />}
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

/** 가부킹 완료 때 넣은 기간과 계약 대상. 같은 그룹은 한 번에 승인했거나 함께 고친 부킹이다. */
function ApprovalFacts({
  booking,
  approval,
  today,
}: {
  booking: AdminPartnerBooking;
  approval: AdminBookingApproval;
  today: string;
}) {
  return (
    <section aria-labelledby="booking-approval" className="flex flex-col gap-3 rounded-md border border-brand-gray-200 px-4 py-3">
      <h3 id="booking-approval" className="text-sm font-bold text-brand-black">
        가부킹 완료 정보
      </h3>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <InfoItem label="계약 기간">
          <span className="flex flex-wrap items-center gap-2">
            <span className="tabular-nums">{approvalPeriodText(approval)}</span>
            {booking.status === 'APPROVED' && isApprovalEnded(approval, today) && <ApprovalEndedBadge />}
          </span>
        </InfoItem>
        <InfoItem label="계약 대상">
          <span className="break-words">{approval.contractTargetName}</span>
        </InfoItem>
        <div className="sm:col-span-2">
          <InfoItem label="승인 그룹">
            <span className="break-all font-mono text-xs">{approval.groupId}</span>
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
      <InfoItem label="파트너">{booking.agencyName}</InfoItem>
      <InfoItem label="신청한 직원">{booking.requesterName}</InfoItem>
      <InfoItem label="신청일시">
        <span className="tabular-nums">{formatKstDateTime(booking.createdAt)}</span>
      </InfoItem>
      <InfoItem label="만료 일시">
        <span className="tabular-nums">{holdExpiryText(booking)}</span>
      </InfoItem>
      <InfoItem label="희망 시작일">
        <span className="tabular-nums">{booking.desiredStartDate}</span>
      </InfoItem>
      <InfoItem label="구역 판정">
        <ZoneJudgementView booking={booking} />
      </InfoItem>
      <InfoItem label="광고주">
        <span className="break-words">{booking.advertiserName ?? '—'}</span>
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
