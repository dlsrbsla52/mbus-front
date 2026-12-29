import type { ReactNode } from 'react';
import { NO_INDEX } from '@/lib/site/metadata';

export const metadata = NO_INDEX;

export default function ForbiddenLayout({ children }: { children: ReactNode }) {
  return children;
}
