import { Suspense } from 'react';
import SubPageLayout from '@/components/site/SubPageLayout';
import FaqList from '@/components/site/FaqList';
import { publicPageMetadata } from '@/lib/site/metadata';

export const metadata = publicPageMetadata('/support/faq/');

export default function Page() {
  return (
    <SubPageLayout section="support" current="/support/faq">
      <Suspense fallback={null}>
        <FaqList />
      </Suspense>
    </SubPageLayout>
  );
}
