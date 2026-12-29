import SubPageLayout from '@/components/site/SubPageLayout';
import { COMPANY_GREETING } from '@/constants/site';
import { publicPageMetadata } from '@/lib/site/metadata';

export const metadata = publicPageMetadata('/company/');

export default function GreetingPage() {
  return (
    <SubPageLayout section="company" current="/company" bare>
      <div className="mx-auto max-w-[1430px] px-[15px] pt-12 md:pt-20">
        <div className="flex flex-col items-center gap-8 md:flex-row md:gap-0">
          <div className="w-full md:w-1/2">
            {/* eslint-disable-next-line @next/next/no-img-element -- 정적 export 대상 */}
            <img
              src="/images/site/greeting.webp"
              alt="서울버스 월 이용객수 2.7억명, 서울시내버스 차량 인가 대수 7,383대, 일 평균 운행시간 18시간"
              className="w-full max-w-[540px]"
            />
          </div>
          <h2 className="w-full text-center text-[24px] font-bold text-[#007bff] md:w-1/2 md:text-[32px]">
            서울버스TV정류장 독점광고
          </h2>
        </div>

        <div className="mx-auto max-w-[1000px] space-y-7 py-16 text-[15px] font-bold leading-relaxed text-[#222] md:py-24 md:text-[17px]">
          {COMPANY_GREETING.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      </div>
      <div
        className="h-[200px] bg-cover bg-center md:h-[320px]"
        style={{ backgroundImage: 'url(/images/site/greeting-band.webp)' }}
        aria-hidden
      />
    </SubPageLayout>
  );
}
