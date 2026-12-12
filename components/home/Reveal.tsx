'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { initialRevealPhase, type RevealPhase } from '@/lib/site/home';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

interface RevealProps {
  children: ReactNode;
  className?: string;
  /** 같은 줄의 요소를 차례로 보이게 할 때의 지연(ms) */
  delay?: number;
}

/**
 * 스크롤 등장 효과. 화면 아래에 있던 요소가 들어올 때 한 번만 살짝 떠오른다.
 * 정적 HTML과 첫 화면 요소는 처음부터 보이고, `prefers-reduced-motion`이면 효과를 쓰지 않는다.
 */
export default function Reveal({ children, className = '', delay = 0 }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<RevealPhase>('static');

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;

    let observedOnce = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!observedOnce) {
          observedOnce = true;
          const start = initialRevealPhase(
            entry.boundingClientRect.top,
            window.innerHeight,
            window.matchMedia(REDUCED_MOTION_QUERY).matches,
          );
          if (start === 'static') observer.disconnect();
          else setPhase('hidden');
          return;
        }
        if (entry.isIntersecting) {
          setPhase('shown');
          observer.disconnect();
        }
      },
      { rootMargin: '0px 0px -10% 0px', threshold: 0.1 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const motion =
    phase === 'static'
      ? ''
      : `transition duration-700 ease-out motion-reduce:transition-none ${phase === 'hidden' ? 'translate-y-6 opacity-0' : ''}`;

  return (
    <div
      ref={ref}
      className={`${motion} ${className}`.trim()}
      style={phase === 'shown' && delay > 0 ? { transitionDelay: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  );
}
