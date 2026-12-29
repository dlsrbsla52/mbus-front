import { Suspense } from 'react';
import SubPageLayout from '@/components/site/SubPageLayout';
import PortfolioBoard from '@/components/site/PortfolioBoard';
import { publicPageMetadata } from '@/lib/site/metadata';

export const metadata = publicPageMetadata('/portfolio/');

export default function PortfolioPage() {
  return (
    <SubPageLayout section="portfolio" current="/portfolio" compactTop>
      <Suspense fallback={null}>
        <PortfolioBoard />
      </Suspense>
    </SubPageLayout>
  );
}
