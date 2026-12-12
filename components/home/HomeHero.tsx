import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { SITE_INQUIRY_LINK, SITE_MEDIA_LINK } from '@/constants/navigation';
import StopScreen from './StopScreen';
import { HOME_CONTAINER, PRIMARY_BUTTON, SECONDARY_BUTTON_DARK } from './styles';

/** 배경 노선선 장식. 한 정류장(분홍)이 "이번 정류장"이다. */
function RouteLine() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-10 -z-10 lg:bottom-14">
      <div className="relative mx-auto h-3 max-w-[1430px] px-5 lg:px-[15px]">
        <span className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 bg-linear-to-r from-transparent via-site-sky/35 to-transparent" />
        <div className="relative flex h-full items-center justify-around">
          {[0, 1, 2, 3, 4].map((stop) => (
            <span
              key={stop}
              className={`size-3 rounded-full border-2 ${
                stop === 1 ? 'border-site-pink bg-site-pink' : 'border-site-sky/50 bg-site-ink'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * 홈 첫 화면. 배경 사진(글자가 박혀 있음) 대신 실제 글자 헤드라인과 코드로 그린 정류장 안내 화면 모형을 둔다.
 * 문구는 기존 메인 비주얼 문구만 쓴다.
 */
export default function HomeHero() {
  return (
    <section
      aria-labelledby="home-hero-title"
      className="relative isolate overflow-hidden bg-site-ink text-white [--site-focus:var(--color-site-sky)]"
    >
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[radial-gradient(1100px_620px_at_6%_-8%,color-mix(in_oklab,var(--color-site-navy)_80%,transparent),transparent_72%),radial-gradient(760px_520px_at_102%_108%,color-mix(in_oklab,var(--color-site-pink)_18%,transparent),transparent_70%)]"
      />
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[length:56px_56px] [mask-image:radial-gradient(ellipse_75%_65%_at_62%_42%,black,transparent)]"
      />
      <RouteLine />

      <div
        className={`${HOME_CONTAINER} grid items-center gap-14 pb-28 pt-[118px] lg:min-h-[min(100svh,960px)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-16 lg:pb-32 lg:pt-[150px]`}
      >
        <div className="max-w-[640px]">
          <h1 id="home-hero-title">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-[13px] font-bold text-site-sky sm:text-[14px]">
              <span aria-hidden className="size-2 rounded-full bg-site-pink" />
              서울버스TV 정류장 안내 광고
            </span>{' '}
            <span className="mt-6 block break-keep text-[34px] font-black leading-[1.2] tracking-[-0.03em] sm:text-[46px] lg:text-[54px] xl:text-[60px]">
              시선을 점유하는
              <br />
              단 하나의{' '}
              <span className="mt-1 inline-block whitespace-nowrap rounded-lg bg-site-pink px-[0.18em] pb-[0.04em] leading-[1.18]">프리미엄 광고</span>
            </span>
          </h1>
          <p className="mt-7 break-keep text-[16px] leading-[1.8] text-white/75 sm:text-[18px]">
            정류장 도착 전, 하차 승객의 시선이 모이는 그 순간.
            <br className="hidden sm:block" /> 당신의 브랜드가 정류장을 독점합니다.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link href={SITE_INQUIRY_LINK.href} className={PRIMARY_BUTTON}>
              {SITE_INQUIRY_LINK.label}
              <ArrowRight size={18} aria-hidden />
            </Link>
            <Link href={SITE_MEDIA_LINK.href} className={SECONDARY_BUTTON_DARK}>
              {SITE_MEDIA_LINK.label}
            </Link>
          </div>
        </div>

        <StopScreen />
      </div>
    </section>
  );
}
