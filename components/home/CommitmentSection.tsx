import { HOME_STRENGTHS } from '@/constants/site';
import IntroVideo from './IntroVideo';
import Reveal from './Reveal';
import SectionHeading from './SectionHeading';
import { HOME_CONTAINER } from './styles';

/** 소개 영상 구획: 제목 + 매체 강점 3개(노선선 위 정류장) + 썸네일을 누르면 재생되는 소개 영상. */
export default function CommitmentSection() {
  return (
    <section aria-labelledby="home-commitment-title" className="bg-white py-24 md:py-32">
      <div
        className={`${HOME_CONTAINER} grid gap-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center lg:gap-20`}
      >
        <div>
          <Reveal>
            <SectionHeading
              id="home-commitment-title"
              eyebrow="Seoul Bus Stop Advertising"
              title="서울 대중교통 광고의 새로운 기준"
            />
          </Reveal>

          <div className="relative mt-12">
            <span aria-hidden className="absolute bottom-6 left-5 top-6 w-[3px] -translate-x-1/2 rounded-full bg-site-line" />
            <ol className="space-y-9">
              {HOME_STRENGTHS.map((strength, index) => (
                <li key={strength.title}>
                  <Reveal delay={index * 90} className="relative pl-16">
                    <span
                      aria-hidden
                      className="absolute left-0 top-0 grid size-10 place-items-center rounded-full border-[3px] border-site-navy bg-white text-[13px] font-black tabular-nums text-site-navy"
                    >
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <p className="text-[12px] font-bold uppercase tracking-[0.16em] text-site-pink">Point {index + 1}</p>
                    <h3 className="mt-1.5 break-keep text-[19px] font-bold leading-snug text-site-black md:text-[21px]">
                      {strength.title}
                    </h3>
                    <p className="mt-2 break-keep text-[15px] leading-[1.7] text-site-muted md:text-[16px]">
                      {strength.description}
                    </p>
                  </Reveal>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <Reveal delay={120}>
          <IntroVideo />
        </Reveal>
      </div>
    </section>
  );
}
