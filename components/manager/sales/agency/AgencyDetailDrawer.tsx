'use client';

import { useId, useState, type ReactNode } from 'react';
import Drawer from '@/components/common/Drawer';
import EmptyState from '@/components/common/EmptyState';
import SkeletonBlock from '@/components/common/Skeleton';
import { useRevalidateSales } from '@/hooks/manager/sales/useRevalidateSales';
import { useAgencyDetail } from '@/hooks/manager/sales/useSalesPolicy';
import { AdminCommissionRateService } from '@/lib/api/admin/commission-rate';
import {
  formatFrom,
  formatRate,
  type SalesAgency,
  type SalesAgencyRate,
  type SalesAgencyRateInput,
  type VersionListView,
} from '@/lib/api/sales-model';
import { upcomingVersions } from '@/lib/sales/timeline';
import { agencyRateFields, compareBaseOf, compareRows, sameDateNotice } from '@/lib/sales/version-compare';
import { RegisterBody, RegisterFooter, useRegisterFlow } from '../version/RegisterDrawer';
import VersionCompare, { Notice } from '../version/VersionCompare';
import VersionTimeline from '../version/VersionTimeline';
import { ReasonMeta } from '../version/fields';
import {
  AgencyStatusBadge,
  InfoItem,
  ModeHeading,
  QueryError,
  QueryState,
  SuccessMessage,
  dangerButton,
  formatDateTime,
  primaryButton,
  secondaryButton,
  useModeHeadingFocus,
} from '../shared';
import AccountTaskForm, { ACCOUNT_TASK_SUBMIT, ACCOUNT_TASK_TITLE, type AccountTask } from './AgencyAccountForms';
import AgencyAccounts from './AgencyAccounts';
import { AgencyInfoForm, AgencyRateForm } from './AgencyForms';

/** 드로어가 보여 주는 것. 계정 폼은 할 일(`AccountTask`)을 그대로 들고 있는다. */
type Mode = 'view' | 'edit' | 'rate' | AccountTask;

/**
 * 대행사 하나를 한 드로어에서 처리한다: 기본 정보(이름·상태 수정), 로그인 계정, 현재 요율, 요율 이력(타임라인),
 * 새 요율 등록(입력 → 등록 전 확인 → 등록). 요율 등록은 마스터 관리자만 한다(`canEditRates`).
 */
export default function AgencyDetailDrawer({
  agencyId,
  canEditRates,
  onClose,
}: {
  agencyId: string;
  canEditRates: boolean;
  onClose: () => void;
}) {
  const detail = useAgencyDetail(agencyId);
  const { agency, rates } = detail;
  const revalidate = useRevalidateSales();
  const flow = useRegisterFlow<SalesAgencyRateInput>();
  const [mode, setMode] = useState<Mode>('view');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const editFormId = useId();
  const rateFormId = useId();
  const accountFormId = useId();
  const bodyRef = useModeHeadingFocus(mode);

  const switchMode = (next: Mode) => {
    setNotice('');
    flow.back();
    setMode(next);
  };

  const submitRate = async () => {
    const draft = flow.draft;
    const ok = await flow.submit(
      (input) => AdminCommissionRateService.createAgencyRate(agencyId, input).then(() => undefined),
      { fallback: '파트너 수수료율을 등록하지 못했습니다.' },
    );
    if (!ok || !draft) return;
    switchMode('view');
    setNotice(`${draft.effectiveFrom}부터 ${formatRate(draft.rate)}로 등록했습니다.`);
    await revalidate({ type: 'AGENCY_RATE', agencyId });
  };

  const footer =
    mode === 'view' ? (
      <>
        <button type="button" onClick={onClose} className={secondaryButton}>
          닫기
        </button>
        {agency && (
          <button type="button" onClick={() => switchMode('edit')} className={secondaryButton}>
            정보 수정
          </button>
        )}
        {agency && canEditRates && (
          <button type="button" onClick={() => switchMode('rate')} className={primaryButton}>
            수수료율 변경 등록
          </button>
        )}
      </>
    ) : mode === 'edit' ? (
      <>
        <button type="button" onClick={() => switchMode('view')} disabled={saving} className={secondaryButton}>
          취소
        </button>
        <button type="submit" form={editFormId} disabled={saving} className={primaryButton}>
          {saving ? '저장 중…' : '저장'}
        </button>
      </>
    ) : typeof mode === 'object' ? (
      <>
        <button type="button" onClick={() => switchMode('view')} disabled={saving} className={secondaryButton}>
          취소
        </button>
        <button
          type="submit"
          form={accountFormId}
          disabled={saving}
          className={mode.type === 'SUSPEND' ? dangerButton : primaryButton}
        >
          {saving ? '처리 중…' : ACCOUNT_TASK_SUBMIT[mode.type]}
        </button>
      </>
    ) : (
      <RegisterFooter flow={flow} formId={rateFormId} onCancel={() => switchMode('view')} onSubmit={() => void submitRate()} />
    );

  return (
    <Drawer
      open
      onClose={onClose}
      size="lg"
      busy={saving || flow.submitting}
      title={
        agency ? (
          <span className="flex flex-wrap items-center gap-2">
            {agency.name}
            <AgencyStatusBadge status={agency.status} />
          </span>
        ) : (
          '파트너'
        )
      }
      description="기본 정보, 로그인 계정, 수수료율과 변경 이력을 한곳에서 보고 고칩니다."
      footer={footer}
    >
      <div ref={bodyRef} className="flex flex-col gap-5">
        <SuccessMessage message={notice} />
        {!agency ? (
          detail.error ? (
            <QueryError error={detail.error} fallback="파트너를 불러오지 못했습니다." onRetry={() => void detail.mutate()} />
          ) : (
            <SkeletonBlock lines={5} label="파트너 불러오는 중" />
          )
        ) : mode === 'edit' ? (
          <>
            <ModeHeading>정보 수정</ModeHeading>
            <AgencyInfoForm
              formId={editFormId}
              agency={agency}
              onSubmittingChange={setSaving}
              onSaved={async (updated) => {
                switchMode('view');
                setNotice(`파트너 정보를 수정했습니다: ${updated.name}`);
                await revalidate({ type: 'AGENCY', agencyId });
              }}
            />
          </>
        ) : mode === 'rate' ? (
          <>
            <ModeHeading>수수료율 변경 등록</ModeHeading>
            <RegisterBody
              flow={flow}
              form={<AgencyRateForm formId={rateFormId} base={rates.current} onNext={flow.next} />}
              confirm={(draft) => {
                const base = compareBaseOf(rates.versions, draft.effectiveFrom);
                return (
                  <VersionCompare
                    kind="AGENCY_RATE"
                    effectiveFrom={draft.effectiveFrom}
                    base={base}
                    rows={compareRows(base.version ? agencyRateFields(base.version) : null, agencyRateFields(draft))}
                    sameDate={sameDateNotice('AGENCY_RATE', rates.versions, draft.effectiveFrom)}
                    reason={draft.reason}
                  />
                );
              }}
            />
          </>
        ) : typeof mode === 'object' ? (
          <>
            <ModeHeading>{ACCOUNT_TASK_TITLE[mode.type]}</ModeHeading>
            <AccountTaskForm
              formId={accountFormId}
              agencyId={agencyId}
              task={mode}
              onSubmittingChange={setSaving}
              onDone={async (message) => {
                switchMode('view');
                setNotice(message);
                await revalidate({ type: 'AGENCY_ACCOUNT', agencyId });
              }}
            />
          </>
        ) : (
          <AgencyView
            agency={agency}
            accounts={<AgencyAccounts agency={agency} onTask={switchMode} onLogoutStart={() => setNotice('')} />}
            rates={rates}
            ratesError={rates.error}
            onRetryRates={() => void rates.mutate()}
            onRegister={canEditRates ? () => switchMode('rate') : undefined}
          />
        )}
      </div>
    </Drawer>
  );
}

function AgencyView({
  agency,
  accounts,
  rates,
  ratesError,
  onRetryRates,
  onRegister,
}: {
  agency: SalesAgency;
  /** 로그인 계정 영역. */
  accounts: ReactNode;
  rates: VersionListView<SalesAgencyRate> & { data?: SalesAgencyRate[]; isLoading: boolean; today: string };
  ratesError: unknown;
  onRetryRates: () => void;
  onRegister?: () => void;
}) {
  const next = upcomingVersions(rates.versions, rates.today)[0] ?? null;
  return (
    <>
      <ModeHeading>기본 정보</ModeHeading>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <InfoItem label="상태">
          <AgencyStatusBadge status={agency.status} />
        </InfoItem>
        <InfoItem label="등록일시">
          <span className="tabular-nums">{formatDateTime(agency.createdAt)}</span>
        </InfoItem>
        <InfoItem label="수정일시">
          <span className="tabular-nums">{formatDateTime(agency.updatedAt)}</span>
        </InfoItem>
      </dl>

      {accounts}

      <section aria-labelledby="agency-current-rate" className="rounded-lg border border-brand-gray-200 p-4">
        <h3 id="agency-current-rate" className="text-sm font-bold text-brand-black">
          현재 수수료율
        </h3>
        {rates.isLoading && !rates.data ? (
          <div className="mt-3">
            <SkeletonBlock lines={2} label="현재 수수료율 불러오는 중" />
          </div>
        ) : rates.current ? (
          <p className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-3xl font-black tabular-nums text-brand-black">{formatRate(rates.current.rate)}</span>
            <span className="text-sm tabular-nums text-brand-gray-500">{formatFrom(rates.current.effectiveFrom)} 적용 중</span>
          </p>
        ) : (
          <div className="mt-2">
            <Notice tone="warning">오늘 적용되는 수수료율이 없어 이 파트너 판매분의 수수료 정산이 보류됩니다.</Notice>
          </div>
        )}
        {next && (
          <p className="mt-2 text-sm text-brand-gray-600">
            변경 예정 <strong className="tabular-nums">{formatRate(next.rate)}</strong>
            <span className="tabular-nums"> · {formatFrom(next.effectiveFrom)}</span>
          </p>
        )}
      </section>

      <section aria-labelledby="agency-rate-history" className="flex flex-col gap-3">
        <h3 id="agency-rate-history" className="text-sm font-bold text-brand-black">
          변경 이력
        </h3>
        <QueryState error={ratesError} hasData={rates.data != null} fallback="파트너 수수료율을 불러오지 못했습니다." onRetry={onRetryRates}>
          <VersionTimeline<SalesAgencyRate>
            label={`${agency.name} 수수료율 변경 이력`}
            versions={rates.versions}
            statuses={rates.statuses}
            loading={rates.isLoading}
            renderSummary={(rate) => <p className="text-lg font-bold tabular-nums text-brand-black">{formatRate(rate.rate)}</p>}
            renderMeta={(rate) => <ReasonMeta reason={rate.reason} createdAt={rate.createdAt} />}
            empty={
              <EmptyState
                title="등록된 수수료율이 없습니다."
                description="수수료율이 없으면 이 파트너 판매분의 수수료 정산이 보류됩니다."
                action={
                  onRegister && (
                    <button type="button" onClick={onRegister} className={primaryButton}>
                      수수료율 등록
                    </button>
                  )
                }
              />
            }
          />
        </QueryState>
      </section>
    </>
  );
}
