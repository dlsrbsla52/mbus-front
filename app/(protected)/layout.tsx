import ProtectedShell from '@/components/auth/ProtectedShell';
import { NO_INDEX } from '@/lib/site/metadata';

export const metadata = NO_INDEX;

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ProtectedShell>{children}</ProtectedShell>;
}
