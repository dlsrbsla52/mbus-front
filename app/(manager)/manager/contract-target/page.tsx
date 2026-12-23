'use client';

import ContractTargetList from '@/components/manager/contract-target/ContractTargetList';
import NavItemGuard from '@/components/manager/NavItemGuard';
import { CONTRACT_TARGET_NAV } from '@/constants/navigation';

export default function ManagerContractTargetPage() {
  return (
    <NavItemGuard item={CONTRACT_TARGET_NAV}>
      <ContractTargetList />
    </NavItemGuard>
  );
}
