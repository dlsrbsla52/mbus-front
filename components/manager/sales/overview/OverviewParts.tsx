'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import SkeletonBlock from '@/components/common/Skeleton';
import { formatFrom } from '@/lib/api/sales-model';
import { QueryError } from '../shared';

const LINK_CLASS =
  'inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-brand-gray-200 bg-white px-2.5 py-1 text-xs font-semibold text-brand-gray-700 hover:bg-brand-gray-50 focus:outline-none focus:ring-2 focus:ring-brand-blue';

/** 관리 화면으로 가는 링크. */
export function ManageLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={LINK_CLASS}>
      {children}
      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
    </Link>
  );
}

/** 등록 드로어를 연 채로 관리 화면을 여는 링크. */
export function RegisterLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={LINK_CLASS}>
      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
      {children}
    </Link>
  );
}

/** 개요의 영역 하나. 제목·설명·오른쪽 링크와 내용. */
export function OverviewCard({
  id,
  title,
  description,
  links,
  wide,
  children,
}: {
  id: string;
  title: string;
  description?: ReactNode;
  links?: ReactNode;
  /** 두 칸을 모두 쓰는 영역. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className={`flex min-w-0 flex-col gap-4 rounded-lg border border-brand-gray-200 bg-white p-5 ${wide ? 'xl:col-span-2' : ''}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id={id} className="text-base font-bold text-brand-black">
            {title}
          </h2>
          {description && <p className="mt-0.5 text-xs text-brand-gray-500">{description}</p>}
        </div>
        {links && <div className="flex flex-wrap gap-2">{links}</div>}
      </div>
      {children}
    </section>
  );
}

/** 적용 예정 판 목록. 비었으면 그렇다고 말한다. */
export function UpcomingList({ items }: { items: { key: string; date: string; text: ReactNode }[] }) {
  return (
    <div>
      <h3 className="text-xs font-semibold text-brand-gray-600">적용 예정</h3>
      {items.length === 0 ? (
        <p className="mt-1 text-sm text-brand-gray-500">기준일 뒤에 시작하는 판이 없습니다.</p>
      ) : (
        <ul className="mt-1 flex flex-col gap-1">
          {items.map((item) => (
            <li key={item.key} className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="inline-flex rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning-strong">
                적용 예정
              </span>
              <span className="font-semibold tabular-nums text-brand-black">{formatFrom(item.date)}</span>
              <span className="text-brand-gray-600">{item.text}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const changesText = (count: number) => (count === 0 ? '값 변화 없음' : `바뀌는 값 ${count}개`);

/** 영역의 불러오는 중·오류. 오류면 같은 자리에 다시 시도를 둔다. */
export function AreaState({
  label,
  loading,
  error,
  onRetry,
  children,
}: {
  /** 영역 이름(예: 판매 조건). 불러오는 중·실패 문구에 쓴다. */
  label: string;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  children: ReactNode;
}) {
  if (error) return <QueryError error={error} fallback={`${label} 영역을 불러오지 못했습니다.`} onRetry={onRetry} />;
  if (loading) return <SkeletonBlock lines={4} label={`${label} 불러오는 중`} />;
  return <>{children}</>;
}
