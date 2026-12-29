'use client';

import Link from 'next/link';
import useSWR from 'swr';
import { ArrowRight, Clock, MapPin, Phone, RotateCw } from 'lucide-react';
import { ContentService } from '@/lib/api/content';
import { COMPANY_INFO } from '@/constants/site';
import { SITE_INQUIRY_LINK } from '@/constants/navigation';
import { formatSiteDate } from '@/components/site/format';
import Reveal from './Reveal';
import { HOME_CONTAINER, PRIMARY_BUTTON } from './styles';

const NOTICE_COUNT = 5;

const CARD_EYEBROW = 'text-[12px] font-bold uppercase tracking-[0.16em]';
const CARD_TITLE = 'mt-2 text-[24px] font-bold tracking-[-0.02em] md:text-[26px]';

/** 공지 목록 자리. 불러오는 중·실패·빈 목록을 목록과 같은 자리·높이에서 보여 준다. */
function NoticeList() {
  const { data, error, isValidating, mutate } = useSWR(['home-notices'], () =>
    ContentService.notices({ page: 0, size: NOTICE_COUNT }),
  );

  if (error && !data) {
    return (
      <div role="alert" className="flex min-h-[280px] flex-col items-center justify-center gap-4 text-center">
        <p className="text-[15px] text-site-body">공지사항을 불러오지 못했습니다.</p>
        <button
          type="button"
          onClick={() => void mutate()}
          disabled={isValidating}
          className="site-focus inline-flex h-10 items-center gap-2 rounded-full border border-site-line px-5 text-[14px] font-bold text-site-navy transition-colors hover:border-site-navy disabled:opacity-60"
        >
          <RotateCw aria-hidden size={15} className={isValidating ? 'motion-safe:animate-spin' : ''} />
          다시 시도
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <ul aria-busy="true" className="divide-y divide-site-line">
        <li className="sr-only">불러오는 중…</li>
        {Array.from({ length: NOTICE_COUNT }, (_, index) => (
          <li key={index} aria-hidden className="flex items-center justify-between gap-6 py-[19px]">
            <span className="h-4 w-3/5 rounded bg-site-surface motion-safe:animate-pulse" />
            <span className="h-4 w-20 rounded bg-site-surface motion-safe:animate-pulse" />
          </li>
        ))}
      </ul>
    );
  }

  if (data.content.length === 0) {
    return (
      <p className="flex min-h-[280px] items-center justify-center text-[15px] text-site-muted">등록된 공지사항이 없습니다.</p>
    );
  }

  return (
    <ul className="divide-y divide-site-line">
      {data.content.map((notice) => (
        <li key={notice.id}>
          <Link
            href={`/support/notice/detail?id=${notice.id}`}
            className="site-focus group flex items-center gap-4 rounded-sm py-4"
          >
            {notice.pinned && (
              <span className="shrink-0 rounded-full border border-site-pink px-2 py-0.5 text-[12px] font-bold text-site-pink">
                공지
              </span>
            )}
            <span className="min-w-0 flex-1 truncate text-[15px] text-site-body transition-colors group-hover:text-site-navy md:text-[16px]">
              {notice.title}
            </span>
            <time dateTime={notice.publishedAt} className="shrink-0 text-[14px] tabular-nums text-site-subtle">
              {formatSiteDate(notice.publishedAt)}
            </time>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** 홈 하단: 최근 공지 5건 · 온라인 문의(행동 유도) · 고객센터(전화·운영시간·오시는 길). */
export default function CustomerSection() {
  return (
    <section className="bg-site-surface py-24 md:py-28">
      <div className={`${HOME_CONTAINER} grid gap-6 lg:grid-cols-12`}>
        <Reveal className="lg:col-span-7">
          <div className="h-full rounded-2xl bg-white p-7 md:p-10">
            <div className="flex items-end justify-between gap-4 border-b-2 border-site-black pb-5">
              <div>
                <p className={`${CARD_EYEBROW} text-site-navy`}>News</p>
                <h2 id="home-notice-title" className={`${CARD_TITLE} text-site-black`}>
                  공지사항
                </h2>
              </div>
              <Link
                href="/support/notice"
                className="site-focus group inline-flex shrink-0 items-center gap-1 rounded-sm text-[14px] font-bold text-site-muted transition-colors hover:text-site-navy"
              >
                <span className="sr-only">공지사항 </span>
                MORE
                <ArrowRight aria-hidden size={16} className="transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
            <NoticeList />
          </div>
        </Reveal>

        <div className="grid gap-6 lg:col-span-5">
          <Reveal delay={90}>
            <div className="relative h-full overflow-hidden rounded-2xl bg-site-navy p-7 text-white [--site-focus:var(--color-site-sky)] md:p-10">
              <div aria-hidden className="pointer-events-none absolute right-8 top-9 flex items-center gap-2">
                <span className="size-2.5 rounded-full border-2 border-white/40" />
                <span className="h-[2px] w-10 bg-white/30" />
                <span className="size-3.5 rounded-full bg-site-pink" />
              </div>
              <p className={`${CARD_EYEBROW} text-site-sky`}>Q&amp;A</p>
              <h2 className={CARD_TITLE}>온라인 문의</h2>
              <p className="mt-3 break-keep text-[16px] leading-[1.7] text-white/80">궁금한 사항을, 신속히 도와드립니다</p>
              <Link href={SITE_INQUIRY_LINK.href} className={`${PRIMARY_BUTTON} mt-8`}>
                {SITE_INQUIRY_LINK.label}
                <ArrowRight aria-hidden size={18} />
              </Link>
            </div>
          </Reveal>

          <Reveal delay={180}>
            <div className="h-full rounded-2xl bg-white p-7 md:p-10">
              <p className={`${CARD_EYEBROW} text-site-navy`}>Customer Center</p>
              <h2 className={`${CARD_TITLE} text-site-black`}>고객센터</h2>
              <a
                href={`tel:${COMPANY_INFO.tel}`}
                className="site-focus mt-5 inline-flex items-center gap-3 rounded-sm text-[28px] font-black tabular-nums tracking-[-0.01em] text-site-black transition-colors hover:text-site-navy md:text-[32px]"
              >
                <Phone aria-hidden className="size-6 text-site-pink" />
                <span className="sr-only">전화 </span>
                {COMPANY_INFO.tel}
              </a>
              <ul className="mt-6 space-y-3 text-[15px] leading-[1.6] text-site-body">
                <li className="flex gap-3">
                  <Clock aria-hidden className="mt-[3px] size-[18px] shrink-0 text-site-navy" />
                  <span>
                    <span className="sr-only">운영시간 </span>
                    {COMPANY_INFO.hours.map((line) => (
                      <span key={line} className="block">
                        {line}
                      </span>
                    ))}
                  </span>
                </li>
                <li className="flex gap-3">
                  <MapPin aria-hidden className="mt-[3px] size-[18px] shrink-0 text-site-navy" />
                  <span className="break-keep">
                    <span className="sr-only">주소 </span>
                    {COMPANY_INFO.address} {COMPANY_INFO.addressDetail}
                    <span className="mt-0.5 block text-[14px] text-site-subtle">{COMPANY_INFO.directions}</span>
                  </span>
                </li>
              </ul>
              <Link
                href="/company/location"
                className="site-focus group mt-7 inline-flex items-center gap-1.5 rounded-sm text-[15px] font-bold text-site-navy"
              >
                오시는 길
                <ArrowRight aria-hidden size={16} className="transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
