'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import {
  dangerButton as baseDangerButton,
  errorText,
  primaryButton as basePrimaryButton,
  secondaryButton as baseSecondaryButton,
} from '@/components/manager/content/shared';
import { SALES_AGENCY_STATUS_LABEL, type SalesAgencyStatus } from '@/lib/api/sales-model';

export { errorText };

/** 판매 정책 화면 버튼. 좁은 칸·드로어 실행 줄에서도 글자가 두 줄로 깨지지 않게 줄을 바꾸지 않는다. */
export const primaryButton = `${basePrimaryButton} whitespace-nowrap`;
export const secondaryButton = `${baseSecondaryButton} whitespace-nowrap`;
export const dangerButton = `${baseDangerButton} whitespace-nowrap`;

/** 표·타임라인 줄 안의 작은 글자 버튼(자세히·기간 추가·취소 등). */
export const rowActionButton =
  'inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-blue disabled:opacity-40';

const AGENCY_BADGE: Record<SalesAgencyStatus, string> = {
  ACTIVE: 'bg-success-soft text-success-strong',
  INACTIVE: 'bg-brand-gray-100 text-brand-gray-600',
};

export function AgencyStatusBadge({ status }: { status: SalesAgencyStatus }) {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${AGENCY_BADGE[status] ?? AGENCY_BADGE.INACTIVE}`}
    >
      {SALES_AGENCY_STATUS_LABEL[status] ?? status}
    </span>
  );
}

/** 조회 실패. 빈 목록과 구분해 같은 자리에 보여 주고 다시 시도할 수 있게 한다. */
export function QueryError({ error, fallback, onRetry }: { error: unknown; fallback: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger"
    >
      <span>{errorText(error, fallback)}</span>
      <button type="button" className="whitespace-nowrap text-sm font-semibold underline" onClick={onRetry}>
        다시 시도
      </button>
    </div>
  );
}

/**
 * 조회 상태를 한 자리에서 고른다. 데이터가 있으면 오류가 나도 지우지 않고 위에 오류만 얹는다(DESIGN.md Interaction states).
 * 데이터가 없고 오류면 그 자리에 오류와 다시 시도를 보인다.
 */
export function QueryState({
  error,
  hasData,
  fallback,
  onRetry,
  children,
}: {
  error: unknown;
  hasData: boolean;
  fallback: string;
  onRetry: () => void;
  children: ReactNode;
}) {
  if (error && !hasData) return <QueryError error={error} fallback={fallback} onRetry={onRetry} />;
  return (
    <>
      {error ? <QueryError error={error} fallback={`${fallback} 마지막으로 불러온 내용을 보여 줍니다.`} onRetry={onRetry} /> : null}
      {children}
    </>
  );
}

export function FormError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
      {message}
    </p>
  );
}

export function SuccessMessage({ message }: { message: string }) {
  if (!message) return null;
  return (
    <p role="status" className="rounded-md border border-success/30 bg-success-soft px-3 py-2 text-sm text-success-strong">
      {message}
    </p>
  );
}

/** 상세 보기의 이름-값 한 줄. */
export function InfoItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-brand-gray-500">{label}</dt>
      <dd className="mt-1 text-sm text-brand-black">{children}</dd>
    </div>
  );
}

/** 드로어 안에서 보기·폼을 바꿀 때 새 내용의 제목. `useModeHeadingFocus` 가 여기로 포커스를 옮긴다. */
export function ModeHeading({ children }: { children: string }) {
  return (
    <h3 tabIndex={-1} data-mode-heading className="text-base font-bold text-brand-black focus:outline-none">
      {children}
    </h3>
  );
}

/** 모드를 바꾼 버튼은 실행 줄에서 사라지므로 새 모드의 제목으로 포커스를 옮긴다. 드로어 본문에 붙일 ref 를 돌려준다. */
export function useModeHeadingFocus(mode: unknown) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const previousMode = useRef(mode);
  useEffect(() => {
    if (previousMode.current === mode) return;
    previousMode.current = mode;
    bodyRef.current?.querySelector<HTMLElement>('[data-mode-heading]')?.focus();
  }, [mode]);
  return bodyRef;
}

/** 화면 안 영역 제목과 설명, 오른쪽 동작. */
export function SectionHeading({
  id,
  title,
  description,
  actions,
}: {
  id: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div>
        <h2 id={id} className="text-lg font-bold text-brand-black">
          {title}
        </h2>
        {description && <p className="mt-1 text-sm text-brand-gray-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export const formatDateTime = (value: string | null | undefined): string =>
  value
    ? new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' }).format(
        new Date(value),
      )
    : '—';
