'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import SkeletonBlock from '@/components/common/Skeleton';
import { useAgencyAccounts } from '@/hooks/manager/sales/useSalesPolicy';
import { AdminPartnerAccountService } from '@/lib/api/admin/partner-account';
import { MEMBER_STATUS_LABEL, type MemberStatus } from '@/lib/api/member';
import type { PartnerAccount } from '@/lib/api/partner-model';
import type { SalesAgency } from '@/lib/api/sales-model';
import { availableAccountActions, type PartnerAccountAction } from '@/lib/partner/account-form';
import { Notice } from '../version/VersionCompare';
import { FormError, QueryState, SuccessMessage, errorText, formatDateTime, rowActionButton, secondaryButton } from '../shared';
import type { AccountTask } from './AgencyAccountForms';

const STATUS_CLASS: Record<MemberStatus, string> = {
  ACTIVE: 'bg-success-soft text-success-strong',
  INACTIVE: 'bg-brand-gray-100 text-brand-gray-600',
  SUSPENDED: 'bg-danger-soft text-danger',
  WITHDRAWN: 'bg-brand-gray-100 text-brand-gray-600',
};

const ACTION_LABEL: Record<PartnerAccountAction, string> = {
  TEMPORARY_PASSWORD: '임시 비밀번호 발급',
  SUSPEND: '정지',
  UNSUSPEND: '정지 해제',
  LOGOUT: '강제 로그아웃',
};

const ACTION_CLASS: Record<PartnerAccountAction, string> = {
  TEMPORARY_PASSWORD: 'text-brand-blue hover:bg-brand-blue-soft',
  SUSPEND: 'text-danger hover:bg-danger-soft',
  UNSUSPEND: 'text-brand-blue hover:bg-brand-blue-soft',
  LOGOUT: 'text-danger hover:bg-danger-soft',
};

const BADGE = 'inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold';

/**
 * 대행사 상세의 로그인 계정 목록. 만들기·임시 비밀번호·정지·해제는 입력이 있어 드로어의 폼으로 넘기고(`onTask`),
 * 강제 로그아웃은 확인만 받고 여기서 처리한다.
 */
export default function AgencyAccounts({
  agency,
  onTask,
  onLogoutStart,
}: {
  agency: SalesAgency;
  onTask: (task: AccountTask) => void;
  /** 로그아웃 확인을 열 때 부른다. 드로어 위의 앞선 결과 문구를 지운다. */
  onLogoutStart: () => void;
}) {
  const accounts = useAgencyAccounts(agency.id);
  const [logoutTarget, setLogoutTarget] = useState<PartnerAccount | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');

  const onAction = (action: PartnerAccountAction, account: PartnerAccount) => {
    setNotice('');
    setActionError('');
    if (action === 'LOGOUT') {
      onLogoutStart();
      setLogoutTarget(account);
    } else {
      onTask({ type: action, account });
    }
  };

  const onLogout = async (account: PartnerAccount) => {
    setLoggingOut(true);
    try {
      await AdminPartnerAccountService.logout(agency.id, account.memberId);
      setNotice(`모든 기기에서 로그아웃했습니다: ${account.loginId}`);
    } catch (e) {
      setActionError(errorText(e, '로그아웃하지 못했습니다.'));
    } finally {
      setLoggingOut(false);
      setLogoutTarget(null);
    }
  };

  return (
    <section aria-labelledby="agency-accounts" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="agency-accounts" className="text-sm font-bold text-brand-black">
          로그인 계정
        </h3>
        <button
          type="button"
          onClick={() => onTask({ type: 'CREATE' })}
          className={`inline-flex items-center gap-1.5 ${secondaryButton}`}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          계정 만들기
        </button>
      </div>
      {agency.status === 'INACTIVE' && (
        <Notice tone="warning">거래 중지 상태라 이 회사 계정은 로그인할 수 없습니다. 거래 중으로 바꾸면 다시 로그인할 수 있습니다.</Notice>
      )}
      <SuccessMessage message={notice} />
      <FormError message={actionError} />
      <QueryState
        error={accounts.error}
        hasData={accounts.data != null}
        fallback="계정 목록을 불러오지 못했습니다."
        onRetry={() => void accounts.mutate()}
      >
        {!accounts.data ? (
          <SkeletonBlock lines={3} label="계정 목록 불러오는 중" />
        ) : accounts.data.length === 0 ? (
          <p className="text-sm text-brand-gray-500">등록된 계정이 없습니다. 계정을 만들면 이 회사 직원이 로그인할 수 있습니다.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-brand-gray-100 rounded-md border border-brand-gray-200">
            {accounts.data.map((account) => (
              <AccountRow key={account.memberId} account={account} onAction={(action) => onAction(action, account)} />
            ))}
          </ul>
        )}
      </QueryState>

      <ConfirmDialog
        open={logoutTarget != null}
        tone="danger"
        title="강제 로그아웃"
        message={
          logoutTarget
            ? `${logoutTarget.memberName}(${logoutTarget.loginId}) 계정을 모든 기기에서 로그아웃할까요? 계정은 정지되지 않아 다시 로그인할 수 있습니다.`
            : ''
        }
        confirmLabel="로그아웃"
        busy={loggingOut}
        onConfirm={() => logoutTarget && void onLogout(logoutTarget)}
        onCancel={() => setLogoutTarget(null)}
      />
    </section>
  );
}

function AccountRow({ account, onAction }: { account: PartnerAccount; onAction: (action: PartnerAccountAction) => void }) {
  const actions = availableAccountActions(account.status);
  return (
    <li className="flex flex-col gap-1.5 px-3 py-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-brand-black">{account.memberName}</span>
        <span className="text-xs text-brand-gray-500">{account.loginId}</span>
        <span className={`${BADGE} ${STATUS_CLASS[account.status] ?? STATUS_CLASS.INACTIVE}`}>
          {MEMBER_STATUS_LABEL[account.status] ?? account.status}
        </span>
        {account.passwordChangeRequired && (
          <span className={`${BADGE} bg-warning-soft text-warning-strong`}>비밀번호 변경 전</span>
        )}
      </div>
      <p className="break-all text-xs text-brand-gray-600">
        {account.email}
        <span aria-hidden="true"> · </span>
        <span className="tabular-nums">{account.phoneNumber}</span>
        <span aria-hidden="true"> · </span>
        <span className="tabular-nums">{formatDateTime(account.createdAt)} 등록</span>
      </p>
      {actions.length > 0 && (
        <div className="-ml-2 flex flex-wrap gap-1">
          {actions.map((action) => (
            <button
              key={action}
              type="button"
              onClick={() => onAction(action)}
              aria-label={`${account.loginId} ${ACTION_LABEL[action]}`}
              className={`${rowActionButton} ${ACTION_CLASS[action]}`}
            >
              {ACTION_LABEL[action]}
            </button>
          ))}
        </div>
      )}
    </li>
  );
}
