import type { ReactNode } from 'react';

interface SectionHeadingProps {
  /** 구획 `aria-labelledby`가 가리키는 제목 id */
  id: string;
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  /** 어두운 배경 위 */
  dark?: boolean;
}

/** 홈 구획 제목: 노선 표시(분홍 막대) + 영문 머리말 → 제목(h2) → 설명. */
export default function SectionHeading({ id, eyebrow, title, description, dark = false }: SectionHeadingProps) {
  return (
    <div>
      <p
        className={`flex items-center gap-3 text-[13px] font-bold uppercase tracking-[0.16em] ${
          dark ? 'text-site-sky' : 'text-site-navy'
        }`}
      >
        <span aria-hidden className="h-[3px] w-7 rounded-full bg-site-pink" />
        {eyebrow}
      </p>
      <h2
        id={id}
        className={`mt-4 break-keep text-balance text-[28px] font-bold leading-[1.3] tracking-[-0.02em] md:text-[40px] ${
          dark ? 'text-white' : 'text-site-black'
        }`}
      >
        {title}
      </h2>
      {description && (
        <p
          className={`mt-4 break-keep text-[16px] leading-[1.75] md:text-[18px] ${dark ? 'text-white/70' : 'text-site-muted'}`}
        >
          {description}
        </p>
      )}
    </div>
  );
}
