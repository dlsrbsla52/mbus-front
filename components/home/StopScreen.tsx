'use client';

import { useId, useState, type AnimationEvent } from 'react';
import { Bus, Pause, Play } from 'lucide-react';
import { HOME_SCREEN_SLIDES, type HomeScreenSlide } from '@/constants/site';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { isAutoplaying, nextIndex, segmentState } from '@/lib/site/home';

/** 광고 한 칸이 보이는 시간. 진행 막대 애니메이션이 끝나면 다음 광고로 넘어간다. */
const SLIDE_MS = 5000;

/** 광고 칸 자리 표시. 실제 광고주 이름·로고 대신 "YOUR BRAND HERE"만 쓴다. 크기는 화면 너비(cqw)에 맞춘다. */
function AdPlaceholder({ variant }: { variant: HomeScreenSlide['ad'] }) {
  if (variant === 'light') {
    return (
      <div className="relative grid h-full grid-cols-[auto_1fr] items-center gap-[2.6cqw] bg-white p-[3.2cqw]">
        <span className="grid size-[11cqw] place-items-center rounded-full bg-site-surface ring-[0.5cqw] ring-site-navy/15">
          <span className="size-[4.6cqw] rotate-45 rounded-[1.2cqw] bg-site-navy" />
        </span>
        <div>
          <p className="text-[1.5cqw] font-bold tracking-[0.24em] text-site-pink">AD</p>
          <p className="mt-[0.8cqw] text-[4.3cqw] font-black leading-[1.02] tracking-[-0.03em] text-site-navy">
            YOUR BRAND
            <br />
            HERE
          </p>
          <span className="mt-[1.8cqw] block h-[0.9cqw] w-[82%] rounded-full bg-site-line" />
          <span className="mt-[0.9cqw] block h-[0.9cqw] w-[56%] rounded-full bg-site-line" />
        </div>
        <span className="absolute inset-x-0 bottom-0 h-[1.1cqw] bg-site-pink" />
      </div>
    );
  }

  if (variant === 'navy') {
    return (
      <div className="relative flex h-full flex-col items-start justify-center gap-[1.6cqw] overflow-hidden bg-linear-to-br from-site-navy to-site-ink p-[3.2cqw] text-white">
        <span className="absolute -right-[7cqw] -top-[9cqw] size-[26cqw] rounded-full bg-site-sky/30 blur-[4cqw]" />
        <p className="relative text-[1.5cqw] font-bold tracking-[0.24em] text-site-sky">AD</p>
        <p className="relative text-[5.2cqw] font-black leading-none tracking-[-0.03em]">YOUR BRAND</p>
        <span className="relative rounded-[0.8cqw] bg-site-pink px-[1.4cqw] py-[0.5cqw] text-[3.4cqw] font-black tracking-[-0.02em]">
          ON-AIR
        </span>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col justify-between bg-site-pink p-[3.2cqw] text-white">
      <span className="w-fit rounded-[0.6cqw] bg-white/20 px-[1cqw] py-[0.3cqw] text-[1.5cqw] font-bold tracking-[0.24em]">AD</span>
      <p className="text-[6cqw] font-black leading-[0.98] tracking-[-0.03em]">
        YOUR
        <br />
        BRAND HERE
      </p>
      <span className="h-[0.5cqw] w-[10cqw] rounded-full bg-white/70" />
    </div>
  );
}

/** 이번·다음 정류장 표시. 실제 화면처럼 왼쪽에 노선선과 정류장 점을 둔다. */
function StopInfo({ slide }: { slide: HomeScreenSlide }) {
  return (
    <div className="relative h-full overflow-hidden bg-linear-to-b from-site-ink-soft to-site-ink">
      <span className="absolute -right-[7cqw] top-1/2 size-[26cqw] -translate-y-1/2 rounded-full border-[2.6cqw] border-white/[0.04]" />
      <span className="absolute bottom-[24%] left-[6.4cqw] top-[28%] w-[0.6cqw] -translate-x-1/2 rounded-full bg-white/85" />
      <span className="absolute left-[6.4cqw] top-[30%] grid size-[7.4cqw] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[0.6cqw] border-white bg-site-navy">
        <Bus className="size-[3.6cqw] text-white" strokeWidth={2.4} />
      </span>
      <span className="absolute left-[6.4cqw] top-[74%] size-[3cqw] -translate-x-1/2 -translate-y-1/2 rounded-full border-[0.6cqw] border-white bg-site-ink" />

      <div key={slide.current.name} className="absolute inset-0 animate-site-screen-in motion-reduce:animate-none">
        <div className="absolute left-[12.6cqw] right-[1.6cqw] top-[30%] -translate-y-1/2">
          <p className="text-[1.8cqw] font-bold text-site-sky">이번 정류장</p>
          <p className="mt-[0.3cqw] truncate text-[4.2cqw] font-black leading-[1.15] tracking-[-0.02em] text-white">
            {slide.current.name}
          </p>
          <p className="truncate text-[1.5cqw] text-white/60">{slide.current.en}</p>
        </div>
        <div className="absolute left-[12.6cqw] right-[1.6cqw] top-[74%] -translate-y-1/2">
          <p className="text-[1.6cqw] font-bold text-site-sky/90">다음 정류장</p>
          <p className="truncate text-[2.9cqw] font-bold leading-[1.2] text-white">{slide.next.name}</p>
          <p className="truncate text-[1.4cqw] text-white/55">{slide.next.en}</p>
        </div>
      </div>
    </div>
  );
}

/**
 * 첫 화면의 서울버스TV 정류장 안내 화면 모형. 몇 초마다 다음 정류장과 광고 자리 표시로 바뀌고 진행 막대가 찬다.
 * `prefers-reduced-motion`이면 멈춘 채로 시작하고, 재생·정지 버튼과 칸 버튼으로 직접 넘길 수 있다.
 */
export default function StopScreen() {
  const [current, setCurrent] = useState(0);
  const [manualPlay, setManualPlay] = useState<boolean | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const playing = isAutoplaying(manualPlay, reducedMotion);
  const count = HOME_SCREEN_SLIDES.length;
  const slide = HOME_SCREEN_SLIDES[current];
  const captionId = useId();

  const advance = (event: AnimationEvent<HTMLSpanElement>) => {
    if (event.target === event.currentTarget) setCurrent((index) => nextIndex(index, count));
  };

  return (
    <div role="group" aria-labelledby={captionId} className="relative mx-auto w-full max-w-[640px] lg:max-w-none">
      <div aria-hidden className="relative">
        <span className="absolute -top-7 left-[18%] h-7 w-1.5 rounded-t-sm bg-white/15" />
        <span className="absolute -top-7 right-[18%] h-7 w-1.5 rounded-t-sm bg-white/15" />
        <div className="@container rounded-[22px] bg-black/55 p-[1.4%] shadow-[0_40px_80px_-24px_rgba(0,0,0,0.65)] ring-1 ring-white/10">
          <div className="grid aspect-[16/8] grid-cols-[42%_1fr] overflow-hidden rounded-[14px] sm:aspect-[16/7]">
            <StopInfo slide={slide} />
            <div className="relative overflow-hidden">
              <div key={current} className="absolute inset-0 animate-site-screen-in motion-reduce:animate-none">
                <AdPlaceholder variant={slide.ad} />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-5 flex items-center gap-4">
        <p id={captionId} className="min-w-0 flex-1 break-keep text-[13px] text-white/60">
          서울버스TV 정류장 안내 광고 화면 예시
        </p>
        <div className="flex w-[132px] shrink-0 gap-1.5">
          {HOME_SCREEN_SLIDES.map((item, index) => {
            const state = segmentState(index, current);
            return (
              <button
                key={item.current.name}
                type="button"
                onClick={() => setCurrent(index)}
                aria-label={`${index + 1}번째 광고 보기`}
                aria-current={state === 'current' ? 'true' : undefined}
                className="site-focus relative h-6 flex-1 rounded-sm"
              >
                <span className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 overflow-hidden rounded-full bg-white/20">
                  {state === 'done' && <span className="absolute inset-0 bg-white/70" />}
                  {state === 'current' &&
                    (playing ? (
                      <span
                        key={`run-${current}`}
                        onAnimationEnd={advance}
                        className="absolute inset-0 origin-left animate-site-progress bg-site-pink"
                        style={{ animationDuration: `${SLIDE_MS}ms` }}
                      />
                    ) : (
                      <span className="absolute inset-0 bg-site-pink" />
                    ))}
                </span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => setManualPlay(!playing)}
          aria-label={playing ? '광고 자동 전환 정지' : '광고 자동 전환 시작'}
          className="site-focus grid size-10 shrink-0 place-items-center rounded-full border border-white/20 text-white transition-colors hover:bg-white/10"
        >
          {playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
        </button>
      </div>
    </div>
  );
}
