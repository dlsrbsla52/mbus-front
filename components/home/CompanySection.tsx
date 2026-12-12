import Link from 'next/link';
import { ArrowRight, Bus } from 'lucide-react';
import { COMPANY_INFO, HOME_COMPANY_SUMMARY, HOME_STOPS, SUB_VISUAL_CAPTION } from '@/constants/site';
import Reveal from './Reveal';
import SectionHeading from './SectionHeading';
import { HOME_CONTAINER } from './styles';

/** 회사 소개 + 바로가기. 4개 메뉴를 노선선 위의 정류장 카드(번호·이름·한 줄 설명·화살표)로 보여 준다. */
export default function CompanySection() {
  const last = HOME_STOPS.length - 1;

  return (
    <section aria-labelledby="home-company-title" className="bg-white py-24 md:py-32">
      <div className={HOME_CONTAINER}>
        <div className="grid gap-8 lg:grid-cols-12 lg:gap-10">
          <Reveal className="lg:col-span-6">
            <SectionHeading id="home-company-title" eyebrow="Company" title={SUB_VISUAL_CAPTION} />
          </Reveal>
          <Reveal delay={90} className="lg:col-span-5 lg:col-start-8 lg:pt-10">
            <div className="space-y-4 break-keep text-[16px] leading-[1.8] text-site-body md:text-[17px]">
              {HOME_COMPANY_SUMMARY.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          </Reveal>
        </div>

        <Reveal className="mt-16 md:mt-20">
          <p className="flex items-start gap-2 break-keep text-[13px] font-medium leading-relaxed text-site-subtle">
            <Bus aria-hidden size={16} className="mt-[2px] shrink-0 text-site-navy" />
            {COMPANY_INFO.tagline}
          </p>

          <ol className="mt-8 grid gap-4 lg:grid-cols-4 lg:gap-6">
            {HOME_STOPS.map((stop, index) => (
              <li key={stop.href} className="relative">
                {index < last ? (
                  <span
                    aria-hidden
                    className="absolute left-5 top-5 h-[calc(100%+1rem)] w-[3px] -translate-x-1/2 bg-site-navy/25 lg:h-[3px] lg:w-[calc(100%+1.5rem)] lg:translate-x-0 lg:-translate-y-1/2"
                  />
                ) : (
                  <span
                    aria-hidden
                    className="absolute left-5 right-0 top-5 hidden h-[3px] -translate-y-1/2 bg-linear-to-r from-site-navy/25 to-transparent lg:block"
                  />
                )}
                <Link href={stop.href} className="site-focus group relative flex h-full flex-col rounded-2xl pl-16 lg:pl-0 lg:pt-16">
                  <span
                    aria-hidden
                    className="absolute left-0 top-0 grid size-10 place-items-center rounded-full border-[3px] border-site-navy bg-white text-[13px] font-black tabular-nums text-site-navy transition-colors group-hover:border-site-pink group-hover:bg-site-pink group-hover:text-white"
                  >
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="flex flex-1 flex-col rounded-2xl border border-site-line bg-white p-6 transition duration-300 group-hover:-translate-y-1 group-hover:border-site-navy/40 group-hover:shadow-[0_18px_40px_-24px_rgba(11,26,48,0.45)] motion-reduce:transition-none motion-reduce:group-hover:translate-y-0">
                    <span className="text-[20px] font-bold text-site-black">{stop.label}</span>
                    <span className="mt-2 flex-1 break-keep text-[15px] leading-[1.7] text-site-muted">{stop.description}</span>
                    <ArrowRight
                      aria-hidden
                      className="mt-6 size-5 text-site-navy transition-transform group-hover:translate-x-1 motion-reduce:transition-none"
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </Reveal>
      </div>
    </section>
  );
}
