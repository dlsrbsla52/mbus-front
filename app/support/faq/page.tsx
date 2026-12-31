import { Suspense } from 'react';
import SubPageLayout from '@/components/site/SubPageLayout';
import FaqList from '@/components/site/FaqList';
import { loadFaqSnapshot } from '@/lib/site/faq-snapshot';
import { publicPageMetadata } from '@/lib/site/metadata';

export const metadata = publicPageMetadata('/support/faq/');

/** FAQ는 빌드할 때 HTML에 넣고, 화면이 열리면 최신 목록으로 바꾼다. */
export default async function Page() {
  const initialFaqs = await loadFaqSnapshot();

  return (
    <SubPageLayout section="support" current="/support/faq">
      <Suspense fallback={null}>
        <FaqList initialFaqs={initialFaqs} />
      </Suspense>
    </SubPageLayout>
  );
}
