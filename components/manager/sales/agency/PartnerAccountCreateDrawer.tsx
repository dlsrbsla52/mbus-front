'use client';

import { useId, useState } from 'react';
import Drawer from '@/components/common/Drawer';
import EmptyState from '@/components/common/EmptyState';
import FormField, { Select } from '@/components/common/FormField';
import SkeletonBlock from '@/components/common/Skeleton';
import { useRevalidateSales } from '@/hooks/manager/sales/useRevalidateSales';
import { useSalesAgencies } from '@/hooks/manager/sales/useSalesPolicy';
import { accountPartnerOptions } from '@/lib/partner/account-form';
import { Notice } from '../version/VersionCompare';
import { QueryState, primaryButton, secondaryButton } from '../shared';
import AccountTaskForm, { ACCOUNT_TASK_SUBMIT } from './AgencyAccountForms';

/** 만든 계정과 연결한 파트너. */
export interface PartnerAccountCreated {
  agencyId: string;
  message: string;
}

/** 파트너를 골라 그 회사의 로그인 계정을 만드는 드로어. 입력 폼은 파트너 상세의 계정 만들기와 같다. */
export default function PartnerAccountCreateDrawer({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (created: PartnerAccountCreated) => void;
}) {
  const agencies = useSalesAgencies();
  const revalidate = useRevalidateSales();
  const [agencyId, setAgencyId] = useState('');
  const [saving, setSaving] = useState(false);
  const formId = useId();
  const options = accountPartnerOptions(agencies.data ?? []);
  const selected = options.find((option) => option.id === agencyId);

  return (
    <Drawer
      open
      onClose={onClose}
      size="md"
      busy={saving}
      title="파트너 계정 만들기"
      description="파트너 회사 직원이 로그인할 계정을 만들어 고른 파트너에 연결합니다."
      footer={
        <>
          <button type="button" onClick={onClose} disabled={saving} className={secondaryButton}>
            취소
          </button>
          <button type="submit" form={formId} disabled={saving || !selected} className={primaryButton}>
            {saving ? '처리 중…' : ACCOUNT_TASK_SUBMIT.CREATE}
          </button>
        </>
      }
    >
      <QueryState
        error={agencies.error}
        hasData={agencies.data != null}
        fallback="파트너 목록을 불러오지 못했습니다."
        onRetry={() => void agencies.mutate()}
      >
        {!agencies.data ? (
          <SkeletonBlock lines={3} label="파트너 목록 불러오는 중" />
        ) : options.length === 0 ? (
          <EmptyState title="등록된 파트너가 없습니다." description="파트너 메뉴에서 파트너를 먼저 등록하세요." />
        ) : (
          <div className="flex flex-col gap-4">
            <FormField label="파트너" htmlFor={`${formId}-agency`} required>
              <Select
                id={`${formId}-agency`}
                value={agencyId}
                disabled={saving}
                onChange={(e) => setAgencyId(e.target.value)}
              >
                <option value="">파트너를 고르세요</option>
                {options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </FormField>
            {selected?.inactive && (
              <Notice tone="warning">거래 중지된 파트너입니다. 계정을 만들어도 거래 중으로 바꾸기 전에는 로그인할 수 없습니다.</Notice>
            )}
            {selected && (
              <AccountTaskForm
                formId={formId}
                agencyId={selected.id}
                task={{ type: 'CREATE' }}
                onSubmittingChange={setSaving}
                onDone={async (message) => {
                  onCreated({ agencyId: selected.id, message });
                  await revalidate({ type: 'AGENCY_ACCOUNT', agencyId: selected.id });
                }}
              />
            )}
          </div>
        )}
      </QueryState>
    </Drawer>
  );
}
