'use client';

import { useState } from 'react';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import Drawer from '@/components/common/Drawer';
import { AdminPricingPolicyService } from '@/lib/api/admin/pricing-policy';
import type { PricingPolicy, VersionStatus } from '@/lib/api/sales-model';
import { versionRuleText } from '@/lib/sales/version-compare';
import VersionStatusBadge from '../version/VersionStatusBadge';
import { Notice } from '../version/VersionCompare';
import { FormError, dangerButton, errorText, formatDateTime, secondaryButton } from '../shared';
import { PricingPolicyFacts } from './PricingPolicyFacts';

/**
 * 판매 조건 판 상세. 시작 전 판(`deletable`)이면 삭제할 수 있다. 삭제 실패는 드로어 안에 보인다
 * (화면에 띄우면 반투명 배경 뒤에 가려진다).
 */
export default function PricingPolicyDetailDrawer({
  policy,
  status,
  deletable,
  onClose,
  onDeleted,
}: {
  policy: PricingPolicy;
  status: VersionStatus | undefined;
  deletable: boolean;
  onClose: () => void;
  onDeleted: (policy: PricingPolicy) => void | Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const onDelete = async () => {
    setDeleting(true);
    setError('');
    try {
      await AdminPricingPolicyService.remove(policy.id);
      setConfirming(false);
      await onDeleted(policy);
    } catch (e) {
      // 실패는 확인창을 닫고 드로어 안에 보인다.
      setConfirming(false);
      setError(errorText(e, '할인·계약 조건을 삭제하지 못했습니다.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      size="xl"
      busy={deleting}
      title={
        <span className="flex flex-wrap items-center gap-2">
          <span className="tabular-nums">{policy.effectiveFrom}</span>부터 할인·계약 조건
          <VersionStatusBadge status={status} />
        </span>
      }
      description={`${formatDateTime(policy.createdAt)} 등록`}
      footer={
        <>
          {deletable && (
            <button type="button" onClick={() => setConfirming(true)} disabled={deleting} className={dangerButton}>
              {deleting ? '삭제 중…' : '삭제'}
            </button>
          )}
          <button type="button" onClick={onClose} disabled={deleting} className={secondaryButton}>
            닫기
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <FormError message={error} />
        <PricingPolicyFacts policy={policy} />
        <Notice tone="info">
          {deletable ? versionRuleText('PRICING_POLICY') : '적용이 시작된 조건은 고치거나 지울 수 없습니다. 바꾸려면 새 시작일로 변경 등록을 하세요.'}
        </Notice>
      </div>
      <ConfirmDialog
        open={confirming}
        tone="danger"
        title="할인·계약 조건 삭제"
        message={`${policy.effectiveFrom}부터 적용할 할인·계약 조건을 삭제할까요? 삭제하면 되돌릴 수 없습니다.`}
        confirmLabel="삭제"
        busyLabel="삭제 중…"
        busy={deleting}
        onConfirm={() => void onDelete()}
        onCancel={() => setConfirming(false)}
      />
    </Drawer>
  );
}
