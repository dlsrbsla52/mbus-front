'use client';

import type { ReactNode } from 'react';
import ProtectedShell from '@/components/auth/ProtectedShell';
import { errorText } from '@/components/manager/content/shared';
import type { ManagerNavItem } from '@/constants/navigation';
import {
  SALES_AGENCY_STATUS_LABEL,
  VERSION_STATUS_LABEL,
  type SalesAgencyStatus,
  type VersionStatus,
} from '@/lib/api/sales-model';
import { useAuthStore } from '@/store/useAuthStore';

export { errorText, primaryButton, secondaryButton, dangerButton } from '@/components/manager/content/shared';

/**
 * 메뉴 항목과 같은 조건으로 화면을 막는다. 메뉴에서 숨긴 화면을 주소로 열어도 요청을 보내지 않게,
 * 조건을 만족할 때만 내용을 그린다(가드는 조건이 맞지 않으면 /403 으로 보낸다).
 */
export function NavItemGuard({ item, children }: { item: ManagerNavItem; children: ReactNode }) {
  const allowed = useAuthStore(
    (s) =>
      (!item.requirePermission || s.hasPermission(item.requirePermission)) &&
      (!item.requireMemberType || s.hasMemberType(item.requireMemberType)),
  );
  return (
    <ProtectedShell requirePermission={item.requirePermission} requireMemberType={item.requireMemberType}>
      {allowed ? children : null}
    </ProtectedShell>
  );
}

/** 대행사 목록 SWR 키. 대행사 화면과 수수료 요율 화면이 같은 캐시를 쓴다. */
export const SALES_AGENCIES_KEY = 'admin-sales-agencies';

const AGENCY_BADGE: Record<SalesAgencyStatus, string> = {
  ACTIVE: 'bg-success-soft text-success',
  INACTIVE: 'bg-brand-gray-100 text-brand-gray-500',
};

export function AgencyStatusBadge({ status }: { status: SalesAgencyStatus }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${AGENCY_BADGE[status] ?? AGENCY_BADGE.INACTIVE}`}>
      {SALES_AGENCY_STATUS_LABEL[status] ?? status}
    </span>
  );
}

const VERSION_BADGE: Record<VersionStatus, string> = {
  SCHEDULED: 'bg-warning-soft text-amber-700',
  CURRENT: 'bg-success-soft text-success',
  PAST: 'bg-brand-gray-100 text-brand-gray-500',
};

export function VersionStatusBadge({
  status,
  labels = VERSION_STATUS_LABEL,
}: {
  status: VersionStatus | undefined;
  labels?: Record<VersionStatus, string>;
}) {
  if (!status) return null;
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${VERSION_BADGE[status]}`}>
      {labels[status]}
    </span>
  );
}

/** 조회 실패. 빈 목록과 구분해 보여 주고 다시 시도할 수 있게 한다. */
export function QueryError({ error, fallback, onRetry }: { error: unknown; fallback: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">
      <span>{errorText(error, fallback)}</span>
      <button type="button" className="text-sm font-semibold underline" onClick={onRetry}>
        다시 시도
      </button>
    </div>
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
    <p role="status" className="rounded-md border border-success/30 bg-success-soft px-3 py-2 text-sm text-success">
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

/** 표 안의 작은 숫자 입력칸. 오류가 있으면 테두리를 붉게 하고 아래에 문구를 단다. */
export function CellInput({
  error,
  className = '',
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement> & { error?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <input
        {...rest}
        aria-invalid={error ? true : undefined}
        className={`w-full rounded-md border bg-white px-2 py-1.5 text-right font-mono text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue ${
          error ? 'border-danger' : 'border-brand-gray-200'
        } ${className}`}
      />
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}

export const formatDateTime = (value: string | null | undefined): string =>
  value
    ? new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' }).format(
        new Date(value),
      )
    : '—';
