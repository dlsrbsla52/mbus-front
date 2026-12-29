import ManagerShell from '@/components/manager/ManagerShell';
import { NO_INDEX } from '@/lib/site/metadata';

export const metadata = NO_INDEX;

export default function ManagerGroupLayout({ children }: { children: React.ReactNode }) {
  return <ManagerShell>{children}</ManagerShell>;
}
