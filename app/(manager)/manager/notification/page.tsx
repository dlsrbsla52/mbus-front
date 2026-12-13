'use client';

import PageHeader from '@/components/common/PageHeader';
import EmptyState from '@/components/common/EmptyState';

export default function ManagerNotificationPage() {
  return (
    <>
      <PageHeader
        title="갱신 알림"
        description="만료 1개월 전 자동·수동 알림 발송 이력을 관리합니다."
      />
      <EmptyState
        title="알림 발송·이력은 준비 중입니다"
        description="준비되면 이 화면에 표시됩니다."
      />
    </>
  );
}
