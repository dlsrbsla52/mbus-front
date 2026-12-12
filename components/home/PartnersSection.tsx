'use client';

import { useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { PARTNERS, type Partner } from '@/constants/site';
import { marqueeDuration, splitIntoRows } from '@/lib/site/home';
import Reveal from './Reveal';
import SectionHeading from './SectionHeading';
import { HOME_CONTAINER } from './styles';

const PartnerLabel = ({ label, small = false }: { label: string; small?: boolean }) => (
  <span
    className={`whitespace-pre-line break-keep text-center font-bold leading-tight tracking-[-0.01em] text-site-navy ${
      small ? 'text-[11px]' : 'text-[14px]'
    }`}
  >
    {label}
  </span>
);

/** 파트너 카드. 로고는 흑백으로 두었다가 마우스를 올리면 색이 돌아오고, 로고가 없거나 깨지면 같은 크기의 이름 카드가 된다. */
function PartnerCard({ partner, fluid = false }: { partner: Partner; fluid?: boolean }) {
  const [broken, setBroken] = useState(false);
  const showLogo = partner.logo && !broken;

  return (
    <div
      className={`group/card flex h-[76px] items-center justify-center gap-1 rounded-xl bg-white px-5 ${
        fluid ? 'w-full' : 'w-[188px]'
      } ${partner.stacked && showLogo ? 'flex-col' : ''}`}
    >
      {showLogo ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- 정적 export 대상 */}
          <img
            src={partner.logo ?? undefined}
            alt={partner.name}
            decoding="async"
            onError={() => setBroken(true)}
            className={`max-w-full object-contain opacity-80 grayscale transition duration-300 group-hover/card:opacity-100 group-hover/card:grayscale-0 ${
              partner.stacked ? 'max-h-[34px]' : 'max-h-[44px]'
            }`}
          />
          {partner.stacked && <PartnerLabel label={partner.label} small />}
        </>
      ) : (
        <PartnerLabel label={partner.label} />
      )}
    </div>
  );
}

/** 천천히 흐르는 로고 띠 한 줄. 같은 목록을 한 번 더 이어 붙여 끊김 없이 돌고, 복제본은 보조기술에서 숨긴다. */
function MarqueeRow({ partners, reverse, paused }: { partners: Partner[]; reverse: boolean; paused: boolean }) {
  const list = (duplicate: boolean) => (
    <ul aria-hidden={duplicate || undefined} className="flex shrink-0 gap-3 pr-3">
      {partners.map((partner) => (
        <li key={partner.name}>
          <PartnerCard partner={partner} />
        </li>
      ))}
    </ul>
  );

  return (
    <div className="group overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_7%,black_93%,transparent)]">
      <div
        className={`flex w-max animate-site-marquee group-hover:[animation-play-state:paused] ${
          reverse ? '[animation-direction:reverse]' : ''
        } ${paused ? '[animation-play-state:paused]' : ''}`}
        style={{ animationDuration: marqueeDuration(partners.length) }}
      >
        {list(false)}
        {list(true)}
      </div>
    </div>
  );
}

/**
 * "이미 서울버스TV와 함께한 의료기관". 로고 띠 두 줄이 서로 반대 방향으로 천천히 흐른다.
 * 마우스를 올리거나 정지 버튼을 누르면 멈추고, `prefers-reduced-motion`이면 띠 대신 멈춘 격자를 보여 준다.
 */
export default function PartnersSection() {
  const [paused, setPaused] = useState(false);
  const rows = splitIntoRows(PARTNERS, 2);

  return (
    <section
      aria-labelledby="home-partners-title"
      className="relative isolate overflow-hidden bg-site-ink py-24 text-white [--site-focus:var(--color-site-sky)] md:py-28"
    >
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[radial-gradient(900px_480px_at_12%_0%,color-mix(in_oklab,var(--color-site-navy)_70%,transparent),transparent_70%)]"
      />

      <div className={`${HOME_CONTAINER} flex flex-col items-start justify-between gap-8 md:flex-row md:items-end`}>
        <Reveal>
          <SectionHeading
            id="home-partners-title"
            dark
            eyebrow="Mediabus Partners"
            title={
              <>
                이미 <span className="text-site-sky">서울버스TV</span>와 함께한 의료기관
              </>
            }
            description="서울 시민의 하루, 그 안에서 브랜드를 알린 파트너들입니다"
          />
        </Reveal>
        <button
          type="button"
          onClick={() => setPaused((value) => !value)}
          aria-label={paused ? '파트너 로고 흐름 재생' : '파트너 로고 흐름 정지'}
          className="site-focus grid size-11 shrink-0 place-items-center rounded-full border border-white/25 text-white transition-colors hover:bg-white/10 motion-reduce:hidden"
        >
          {paused ? <Play size={16} aria-hidden /> : <Pause size={16} aria-hidden />}
        </button>
      </div>

      <div className="mt-12 space-y-3 motion-reduce:hidden md:mt-14">
        {rows.map((row, index) => (
          <MarqueeRow key={row[0]?.name ?? index} partners={row} reverse={index % 2 === 1} paused={paused} />
        ))}
      </div>

      <ul
        className={`${HOME_CONTAINER} mt-12 hidden grid-cols-2 gap-3 motion-reduce:grid sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6`}
      >
        {PARTNERS.map((partner) => (
          <li key={partner.name}>
            <PartnerCard partner={partner} fluid />
          </li>
        ))}
      </ul>
    </section>
  );
}
