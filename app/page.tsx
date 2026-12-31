import HomeHero from '@/components/home/HomeHero';
import CommitmentSection from '@/components/home/CommitmentSection';
import PartnersSection from '@/components/home/PartnersSection';
import CompanySection from '@/components/home/CompanySection';
import CustomerSection from '@/components/home/CustomerSection';
import SiteSWRConfig from '@/components/site/SiteSWRConfig';
import { publicPageMetadata } from '@/lib/site/metadata';
import { siteStructuredData, toJsonLd } from '@/lib/site/structured-data';

export const metadata = publicPageMetadata('/');

/** 홈. 기존 mbus.co.kr 메인과 같은 순서(첫 화면 → 소개 영상 → 파트너 → 회사·바로가기 → 고객 영역)로 구성한다. */
export default function Home() {
  return (
    <SiteSWRConfig>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toJsonLd(siteStructuredData()) }} />
      <div className="flex w-full flex-col">
        <HomeHero />
        <CommitmentSection />
        <PartnersSection />
        <CompanySection />
        <CustomerSection />
      </div>
    </SiteSWRConfig>
  );
}
