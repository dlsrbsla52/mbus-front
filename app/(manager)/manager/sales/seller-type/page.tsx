'use client';

import { Suspense } from 'react';
import NavItemGuard from '@/components/manager/NavItemGuard';
import SellerTypeManager from '@/components/manager/sales/seller/SellerTypeManager';
import { SELLER_TYPE_NAV } from '@/constants/navigation';

export default function ManagerSellerTypePage() {
  return (
    <NavItemGuard item={SELLER_TYPE_NAV}>
      {/* 목록 조건(기준일·유형·검색어·페이지)을 주소 검색 값으로 읽는다(useSearchParams). */}
      <Suspense fallback={null}>
        <SellerTypeManager />
      </Suspense>
    </NavItemGuard>
  );
}
