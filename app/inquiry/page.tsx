import SubPageLayout from '@/components/site/SubPageLayout';
import InquiryForm from '@/components/site/InquiryForm';
import { publicPageMetadata } from '@/lib/site/metadata';

export const metadata = publicPageMetadata('/inquiry/');

export default function InquiryPage() {
  return (
    <SubPageLayout section="inquiry" current="/inquiry">
      <InquiryForm />
    </SubPageLayout>
  );
}
