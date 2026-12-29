import PartnerShell from '@/components/partner/PartnerShell';
import { NO_INDEX } from '@/lib/site/metadata';

export const metadata = NO_INDEX;

export default function PartnerLayout({ children }: { children: React.ReactNode }) {
  return <PartnerShell>{children}</PartnerShell>;
}
