import { Suspense } from 'react';
import SubPageLayout from '@/components/site/SubPageLayout';
import NoticeBoard from '@/components/site/NoticeBoard';
import { publicPageMetadata } from '@/lib/site/metadata';

export const metadata = publicPageMetadata('/support/notice/');

export default function Page() {
  return (
    <SubPageLayout section="support" current="/support/notice">
      <Suspense fallback={null}>
        <NoticeBoard />
      </Suspense>
    </SubPageLayout>
  );
}
