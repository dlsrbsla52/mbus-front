'use client';

import useSWR from 'swr';
import { useMemo, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, X } from 'lucide-react';
import PageHeader from '@/components/common/PageHeader';
import DataTable, { type DataTableColumn } from '@/components/common/DataTable';
import EmptyState from '@/components/common/EmptyState';
import Modal from '@/components/common/Modal';
import FormField, { Select, TextInput } from '@/components/common/FormField';
import {
  AgencyStatusBadge,
  CellInput,
  FormError,
  QueryError,
  SALES_AGENCIES_KEY,
  SuccessMessage,
  VersionStatusBadge,
  errorText,
  formatDateTime,
  primaryButton,
  secondaryButton,
} from '@/components/manager/sales/shared';
import { COMMISSION_RATE_EDITORS } from '@/constants/navigation';
import { AdminCommissionRateService } from '@/lib/api/admin/commission-rate';
import { AdminSalesAgencyService } from '@/lib/api/admin/sales';
import { kstToday } from '@/lib/api/date-serializer';
import {
  SELLER_TYPES,
  SELLER_TYPE_LABEL,
  formatRate,
  premiumDistrictSummary,
  sortVersionsDesc,
  versionStatuses,
  type CommissionRateTable,
  type PremiumDistrictVersion,
  type SalesAgency,
  type SalesAgencyRate,
  type SellerType,
  type VersionStatus,
} from '@/lib/api/sales-model';
import {
  DISTRICT_CODE_MAX_LENGTH,
  LOW_TIER_COUNT_MAX,
  PREMIUM_DISTRICT_MAX_COUNT,
  REASON_MAX_LENGTH,
  commissionRateTableFormDefaults,
  commissionRateTableFormSchema,
  earliestEffectiveFrom,
  effectiveFromHint,
  effectiveFromRuleText,
  premiumDistrictFormDefaults,
  premiumDistrictFormSchema,
  salesAgencyRateFormSchema,
  toCommissionRateTableInput,
  toPremiumDistrictVersionInput,
  toSalesAgencyRateInput,
  type CommissionRateTableFormValues,
  type EffectiveFromKind,
  type PremiumDistrictFormValues,
  type SalesAgencyRateFormValues,
} from '@/lib/sales/validation';
import { useAuthStore } from '@/store/useAuthStore';

const RATE_TABLES_KEY = 'admin-commission-rate-tables';
const PREMIUM_DISTRICTS_KEY = 'admin-commission-premium-districts';

/** 등록은 마스터 관리자만 한다. 다른 관리자는 조회만 한다. */
const useCanEditRates = () => useAuthStore((s) => s.hasMemberType(COMMISSION_RATE_EDITORS));

/** 판매자 유형별 요율표, 할증 자치구, 대행사별 요율. 모두 적용 시작일을 가진 판으로 쌓는다. */
export default function CommissionRateManager() {
  const canEdit = useCanEditRates();
  return (
    <>
      <PageHeader
        title="수수료 요율"
        description={`수수료는 할인 뒤 실제 판매 금액에 요율을 곱해 정합니다. 요율은 적용 시작일을 가진 판으로 쌓고, 시작일은 ${effectiveFromRuleText('COMMISSION_RATE_TABLE')}만 고를 수 있습니다. 같은 시작일로 다시 등록하면 나중에 등록한 판(등록 순번이 큰 판)이 적용됩니다.`}
      />
      {!canEdit && (
        <p className="mb-6 rounded-md border border-brand-gray-200 bg-brand-gray-50 px-3 py-2 text-xs text-brand-gray-600">
          요율 등록은 마스터 관리자만 할 수 있습니다. 지금은 조회만 됩니다.
        </p>
      )}
      <div className="flex flex-col gap-10">
        <RateTableSection canEdit={canEdit} />
        <PremiumDistrictSection canEdit={canEdit} />
        <AgencyRateSection canEdit={canEdit} />
      </div>
    </>
  );
}

function SectionHeading({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 id={id} className="text-lg font-bold text-brand-black">
        {title}
      </h2>
      <p className="mt-1 text-sm text-brand-gray-500">{children}</p>
    </div>
  );
}

function EffectiveFromCell({
  effectiveFrom,
  revision,
  status,
}: {
  effectiveFrom: string;
  revision: number;
  status: VersionStatus | undefined;
}) {
  return (
    <div className="flex flex-col items-start gap-1">
      <span className="font-mono text-sm">
        {effectiveFrom}
        {/* 같은 시작일로 다시 등록한 판. 그 시작일에서는 순번이 가장 큰 판만 적용된다. */}
        {revision > 1 && <span className="ml-1 font-sans text-xs text-brand-gray-500">{revision}번째 등록</span>}
      </span>
      <VersionStatusBadge status={status} />
    </div>
  );
}

function ReasonCell({ reason, createdAt }: { reason: string | null; createdAt: string | null }) {
  return (
    <div className="text-xs">
      <p className="text-brand-gray-700">{reason || '—'}</p>
      <p className="mt-0.5 text-brand-gray-500">{formatDateTime(createdAt)}</p>
    </div>
  );
}

function FormActions({ onCancel, submitting, label }: { onCancel?: () => void; submitting: boolean; label: string }) {
  return (
    <div className="flex items-center justify-end gap-2 border-t border-brand-gray-200 pt-4">
      {onCancel && (
        <button type="button" onClick={onCancel} disabled={submitting} className={secondaryButton}>
          취소
        </button>
      )}
      <button type="submit" disabled={submitting} className={primaryButton}>
        {submitting ? '등록 중…' : label}
      </button>
    </div>
  );
}

function BaseNotice({ effectiveFrom }: { effectiveFrom: string }) {
  return (
    <p className="rounded-md border border-brand-gray-200 bg-brand-gray-50 px-3 py-2 text-xs text-brand-gray-600">
      가장 최근 판(<span className="font-mono">{effectiveFrom}</span>)의 값을 채웠습니다. 바꿀 곳만 고치세요.
    </p>
  );
}

// ─── 유형별 요율표 ────────────────────────────────────────────────────────────

function rateSummary(table: CommissionRateTable): string {
  if (table.sellerType === 'SALARIED') {
    const tier =
      table.lowTierCount != null
        ? `낮은 금액 ${table.lowTierCount}개까지 ${formatRate(table.lowTierRate)} · 그 위 ${formatRate(table.baseRate)}`
        : `기본 ${formatRate(table.baseRate)}`;
    return `${tier} · 할증 자치구 ${formatRate(table.premiumRate)}`;
  }
  return `기본 ${formatRate(table.baseRate)} · 할증 자치구 ${formatRate(table.premiumRate)}`;
}

function RateTableSection({ canEdit }: { canEdit: boolean }) {
  const { data, error, isLoading, mutate } = useSWR(RATE_TABLES_KEY, () => AdminCommissionRateService.listTables());
  const today = kstToday();
  const [creatingType, setCreatingType] = useState<SellerType | null>(null);
  const [notice, setNotice] = useState('');

  const byType = useMemo(() => {
    const tables = data ?? [];
    return Object.fromEntries(
      SELLER_TYPES.map((type) => [type, sortVersionsDesc(tables.filter((table) => table.sellerType === type))]),
    ) as Record<SellerType, CommissionRateTable[]>;
  }, [data]);

  return (
    <section className="flex flex-col gap-4" aria-labelledby="rate-table-heading">
      <SectionHeading id="rate-table-heading" title="판매자 유형별 요율표">
        직원 판매분에 씁니다. 급여형은 한 달 판매 정류장을 금액이 낮은 순으로 세워 정해진 개수까지 낮은 요율을 줍니다.
      </SectionHeading>
      <SuccessMessage message={notice} />
      {error && !data ? (
        <QueryError error={error} fallback="요율표를 불러오지 못했습니다." onRetry={() => void mutate()} />
      ) : (
        SELLER_TYPES.map((type) => (
          <RateTableList
            key={type}
            type={type}
            tables={byType[type]}
            today={today}
            loading={isLoading}
            onCreate={
              canEdit
                ? () => {
                    setNotice('');
                    setCreatingType(type);
                  }
                : undefined
            }
          />
        ))
      )}

      {creatingType && (
        <Modal open onClose={() => setCreatingType(null)} size="lg" title={`${SELLER_TYPE_LABEL[creatingType]} 요율표 새 판`}>
          <RateTableForm
            sellerType={creatingType}
            base={byType[creatingType][0] ?? null}
            onCancel={() => setCreatingType(null)}
            onCreated={async (message) => {
              setCreatingType(null);
              setNotice(message);
              await mutate();
            }}
          />
        </Modal>
      )}
    </section>
  );
}

function RateTableList({
  type,
  tables,
  today,
  loading,
  onCreate,
}: {
  type: SellerType;
  tables: CommissionRateTable[];
  today: string;
  loading: boolean;
  onCreate?: () => void;
}) {
  const statuses = useMemo(() => versionStatuses(tables, today), [tables, today]);
  const columns: DataTableColumn<CommissionRateTable>[] = [
    {
      key: 'effectiveFrom',
      header: '적용 시작일',
      width: '150px',
      cell: (table) => (
        <EffectiveFromCell effectiveFrom={table.effectiveFrom} revision={table.revision} status={statuses.get(table.id)} />
      ),
    },
    { key: 'rates', header: '요율', cell: (table) => <span className="text-xs">{rateSummary(table)}</span> },
    ...(type === 'SALARIED'
      ? [
          {
            key: 'premiumCounts',
            header: '할증 자치구 정류장',
            width: '140px',
            cell: (table: CommissionRateTable) => (
              <span className="text-xs">
                {table.premiumCountsTowardTier == null ? '—' : table.premiumCountsTowardTier ? '개수·순위에 넣음' : '개수·순위에서 뺌'}
              </span>
            ),
          },
        ]
      : []),
    {
      key: 'reason',
      header: '사유 · 등록',
      width: '200px',
      cell: (table) => <ReasonCell reason={table.reason} createdAt={table.createdAt} />,
    },
  ];

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-brand-black">{SELLER_TYPE_LABEL[type]}</h3>
        {onCreate && (
          <button type="button" onClick={onCreate} className={`inline-flex items-center gap-1.5 ${secondaryButton}`}>
            <Plus className="h-4 w-4" />새 판 등록
          </button>
        )}
      </div>
      {tables.length === 0 && !loading && (
        <p className="rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-xs text-amber-800">
          요율표가 없으면 이 유형 직원의 수수료는 정산 보류가 됩니다.
        </p>
      )}
      <DataTable
        columns={columns}
        rows={tables}
        rowKey={(table) => table.id}
        loading={loading}
        empty={<EmptyState title={`${SELLER_TYPE_LABEL[type]} 요율표가 없습니다.`} />}
      />
    </div>
  );
}

function RateTableForm({
  sellerType,
  base,
  onCancel,
  onCreated,
}: {
  sellerType: SellerType;
  base: CommissionRateTable | null;
  onCancel: () => void;
  onCreated: (message: string) => void | Promise<void>;
}) {
  const today = kstToday();
  const schema = useMemo(() => commissionRateTableFormSchema(today), [today]);
  const [serverError, setServerError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CommissionRateTableFormValues>({
    resolver: zodResolver(schema),
    defaultValues: commissionRateTableFormDefaults(sellerType, base),
  });
  const salaried = sellerType === 'SALARIED';

  const onSubmit = async (values: CommissionRateTableFormValues) => {
    setServerError('');
    try {
      const input = toCommissionRateTableInput(values);
      await AdminCommissionRateService.createTable(input);
      await onCreated(`${SELLER_TYPE_LABEL[sellerType]} 요율표를 ${input.effectiveFrom}부터 적용하도록 등록했습니다.`);
    } catch (e) {
      setServerError(errorText(e, '요율표를 등록하지 못했습니다.'));
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      <FormError message={serverError} />
      {base && <BaseNotice effectiveFrom={base.effectiveFrom} />}
      <div className="max-w-xs">
        <EffectiveFromField
          id="rate-table-effective-from"
          kind="COMMISSION_RATE_TABLE"
          today={today}
          error={errors.effectiveFrom?.message}
          {...register('effectiveFrom')}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {salaried && (
          <>
            <UnitField
              id="lowTierCount"
              label="낮은 요율 개수"
              unit="개"
              inputMode="numeric"
              hint={`한 달 판매 정류장 중 금액이 낮은 쪽부터 이 개수까지 낮은 요율을 줍니다(0~${LOW_TIER_COUNT_MAX}).`}
              error={errors.lowTierCount?.message}
              {...register('lowTierCount')}
            />
            <UnitField id="lowTierRate" label="낮은 요율" unit="%" error={errors.lowTierRate?.message} {...register('lowTierRate')} />
          </>
        )}
        <UnitField
          id="baseRate"
          label={salaried ? '그 위 정류장 요율' : '기본 요율'}
          unit="%"
          hint={salaried ? undefined : '할증 자치구 밖 정류장에 씁니다.'}
          error={errors.baseRate?.message}
          {...register('baseRate')}
        />
        <UnitField
          id="premiumRate"
          label="할증 자치구 요율"
          unit="%"
          hint="할증 자치구 목록은 아래 할증 자치구에서 따로 관리합니다."
          error={errors.premiumRate?.message}
          {...register('premiumRate')}
        />
      </div>

      {salaried && (
        <label className="flex items-center gap-2 text-sm text-brand-black">
          <input type="checkbox" className="h-4 w-4 accent-brand-blue" {...register('premiumCountsTowardTier')} />
          할증 자치구 정류장도 낮은 요율 개수·순위에 넣습니다
        </label>
      )}

      <ReasonField id="rate-table-reason" error={errors.reason?.message} {...register('reason')} />
      <FormActions onCancel={onCancel} submitting={isSubmitting} label="판 등록" />
    </form>
  );
}

function UnitField({
  id,
  label,
  unit,
  hint,
  error,
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; unit: string; hint?: string; error?: string }) {
  return (
    <FormField label={label} htmlFor={id} required error={error} hint={hint}>
      <div className="flex items-center gap-2">
        <TextInput id={id} inputMode="decimal" className="text-right font-mono" invalid={!!error} {...rest} />
        <span className="shrink-0 text-xs text-brand-gray-500">{unit}</span>
      </div>
    </FormField>
  );
}

/** 적용 시작일 칸. 하한(`min`)과 안내는 `lib/sales/validation.ts` 가 종류(`kind`)와 오늘로 정한다. */
function EffectiveFromField({
  id,
  kind,
  today,
  error,
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  kind: EffectiveFromKind;
  today: string;
  error?: string;
}) {
  return (
    <FormField label="적용 시작일" htmlFor={id} required error={error} hint={effectiveFromHint(kind, today)}>
      <TextInput id={id} type="date" min={earliestEffectiveFrom(kind, today)} max="9999-12-31" invalid={!!error} {...rest} />
    </FormField>
  );
}

function ReasonField({ id, error, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { id: string; error?: string }) {
  return (
    <FormField label="변경 사유" htmlFor={id} error={error}>
      <TextInput id={id} maxLength={REASON_MAX_LENGTH} autoComplete="off" invalid={!!error} {...rest} />
    </FormField>
  );
}

// ─── 할증 자치구 ──────────────────────────────────────────────────────────────

function PremiumDistrictSection({ canEdit }: { canEdit: boolean }) {
  const { data, error, isLoading, mutate } = useSWR(PREMIUM_DISTRICTS_KEY, () =>
    AdminCommissionRateService.listPremiumDistricts(),
  );
  const today = kstToday();
  const versions = useMemo(() => sortVersionsDesc(data ?? []), [data]);
  const statuses = useMemo(() => versionStatuses(versions, today), [versions, today]);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState('');

  const columns: DataTableColumn<PremiumDistrictVersion>[] = [
    {
      key: 'effectiveFrom',
      header: '적용 시작일',
      width: '150px',
      cell: (version) => (
        <EffectiveFromCell effectiveFrom={version.effectiveFrom} revision={version.revision} status={statuses.get(version.id)} />
      ),
    },
    {
      key: 'districts',
      header: '할증 자치구',
      cell: (version) => <span className="text-xs">{premiumDistrictSummary(version.districts)}</span>,
    },
    {
      key: 'reason',
      header: '사유 · 등록',
      width: '200px',
      cell: (version) => <ReasonCell reason={version.reason} createdAt={version.createdAt} />,
    },
  ];

  return (
    <section className="flex flex-col gap-4" aria-labelledby="premium-district-heading">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <SectionHeading id="premium-district-heading" title="할증 자치구">
          요율표의 할증 자치구 요율을 쓰는 자치구 목록입니다. 판마다 목록 전체를 등록합니다.
        </SectionHeading>
        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setNotice('');
              setCreating(true);
            }}
            className={`inline-flex items-center gap-1.5 ${secondaryButton}`}
          >
            <Plus className="h-4 w-4" />새 판 등록
          </button>
        )}
      </div>
      <SuccessMessage message={notice} />
      {error && !data ? (
        <QueryError error={error} fallback="할증 자치구를 불러오지 못했습니다." onRetry={() => void mutate()} />
      ) : (
        <DataTable
          columns={columns}
          rows={versions}
          rowKey={(version) => version.id}
          loading={isLoading}
          empty={<EmptyState title="등록된 할증 자치구 판이 없습니다." description="판이 없으면 모든 정류장에 기본 요율을 씁니다." />}
        />
      )}

      {creating && (
        <Modal open onClose={() => setCreating(false)} size="lg" title="할증 자치구 새 판">
          <PremiumDistrictForm
            base={versions[0] ?? null}
            onCancel={() => setCreating(false)}
            onCreated={async (message) => {
              setCreating(false);
              setNotice(message);
              await mutate();
            }}
          />
        </Modal>
      )}
    </section>
  );
}

function PremiumDistrictForm({
  base,
  onCancel,
  onCreated,
}: {
  base: PremiumDistrictVersion | null;
  onCancel: () => void;
  onCreated: (message: string) => void | Promise<void>;
}) {
  const today = kstToday();
  const schema = useMemo(() => premiumDistrictFormSchema(today), [today]);
  const [serverError, setServerError] = useState('');
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PremiumDistrictFormValues>({
    resolver: zodResolver(schema),
    defaultValues: premiumDistrictFormDefaults(base),
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'districts' });
  const listError = errors.districts?.root?.message ?? errors.districts?.message;

  const onSubmit = async (values: PremiumDistrictFormValues) => {
    setServerError('');
    try {
      const input = toPremiumDistrictVersionInput(values);
      await AdminCommissionRateService.createPremiumDistricts(input);
      await onCreated(
        input.districts.length
          ? `할증 자치구 ${input.districts.length}곳을 ${input.effectiveFrom}부터 적용하도록 등록했습니다.`
          : `${input.effectiveFrom}부터 할증 자치구가 없도록 등록했습니다.`,
      );
    } catch (e) {
      setServerError(errorText(e, '할증 자치구를 등록하지 못했습니다.'));
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      <FormError message={serverError} />
      {base && <BaseNotice effectiveFrom={base.effectiveFrom} />}
      <div className="max-w-xs">
        <EffectiveFromField
          id="premium-district-effective-from"
          kind="PREMIUM_DISTRICT"
          today={today}
          error={errors.effectiveFrom?.message}
          {...register('effectiveFrom')}
        />
      </div>

      <div>
        <p className="text-sm font-semibold text-brand-black">자치구 목록</p>
        <p className="mt-0.5 text-xs text-brand-gray-500">
          정류장 등급표의 시/도·자치구 값과 같은 글자로 입력합니다. 비워 두면 그날부터 할증 자치구가 없습니다.
        </p>
        <table className="mt-2 w-full text-sm">
          <thead>
            <tr className="text-xs text-brand-gray-500">
              <th scope="col" className="pb-1 text-left font-semibold">시/도</th>
              <th scope="col" className="pb-1 text-left font-semibold">자치구</th>
              <th scope="col" className="w-10 pb-1">
                <span className="sr-only">삭제</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {fields.map((field, index) => (
              <tr key={field.id} className="align-top">
                <td className="py-1 pr-2">
                  <CellInput
                    className="text-left font-sans"
                    maxLength={DISTRICT_CODE_MAX_LENGTH}
                    aria-label={`${index + 1}번째 시/도`}
                    error={errors.districts?.[index]?.sidoCode?.message}
                    {...register(`districts.${index}.sidoCode`)}
                  />
                </td>
                <td className="py-1 pr-2">
                  <CellInput
                    className="text-left font-sans"
                    maxLength={DISTRICT_CODE_MAX_LENGTH}
                    aria-label={`${index + 1}번째 자치구`}
                    error={errors.districts?.[index]?.sigunguCode?.message}
                    {...register(`districts.${index}.sigunguCode`)}
                  />
                </td>
                <td className="py-1 text-right">
                  <button
                    type="button"
                    onClick={() => remove(index)}
                    aria-label={`${index + 1}번째 자치구 삭제`}
                    className="rounded-md p-1.5 text-brand-gray-500 hover:bg-brand-gray-100 hover:text-danger"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {fields.length === 0 && <p className="py-2 text-xs text-brand-gray-500">할증 자치구 없음으로 등록합니다.</p>}
        {listError && <p className="mt-1 text-xs text-danger">{listError}</p>}
        <button
          type="button"
          onClick={() => append({ sidoCode: '', sigunguCode: '' })}
          disabled={fields.length >= PREMIUM_DISTRICT_MAX_COUNT}
          className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-blue hover:underline disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
          자치구 추가
        </button>
      </div>

      <ReasonField id="premium-district-reason" error={errors.reason?.message} {...register('reason')} />
      <FormActions onCancel={onCancel} submitting={isSubmitting} label="판 등록" />
    </form>
  );
}

// ─── 대행사 요율 ──────────────────────────────────────────────────────────────

function AgencyRateSection({ canEdit }: { canEdit: boolean }) {
  const { data: agencies, error, isLoading, mutate } = useSWR(SALES_AGENCIES_KEY, () =>
    AdminSalesAgencyService.list(),
  );
  const sorted = useMemo(
    () => [...(agencies ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'ko')),
    [agencies],
  );
  const [agencyId, setAgencyId] = useState('');
  const agency = sorted.find((item) => item.id === agencyId) ?? null;

  return (
    <section className="flex flex-col gap-4" aria-labelledby="agency-rate-heading">
      <SectionHeading id="agency-rate-heading" title="대행사별 요율">
        대행사 판매분에는 대행사마다 고정 요율 하나를 씁니다(개수·금액·자치구 차등 없음).
      </SectionHeading>

      {error && !agencies ? (
        <QueryError error={error} fallback="대행사 목록을 불러오지 못했습니다." onRetry={() => void mutate()} />
      ) : (
        <div className="max-w-sm">
          <FormField label="대행사" htmlFor="agency-rate-agency">
            <Select
              id="agency-rate-agency"
              value={agencyId}
              onChange={(event) => setAgencyId(event.target.value)}
              disabled={isLoading}
            >
              <option value="">{isLoading ? '불러오는 중…' : '대행사를 고르세요'}</option>
              {sorted.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                  {item.status === 'INACTIVE' ? ' (거래 중지)' : ''}
                </option>
              ))}
            </Select>
          </FormField>
          {agencies && agencies.length === 0 && (
            <p className="mt-2 text-xs text-brand-gray-500">등록된 대행사가 없습니다. 대행사 메뉴에서 먼저 등록하세요.</p>
          )}
        </div>
      )}

      {agency && <AgencyRatePanel key={agency.id} agency={agency} canEdit={canEdit} />}
    </section>
  );
}

function AgencyRatePanel({ agency, canEdit }: { agency: SalesAgency; canEdit: boolean }) {
  const { data, error, isLoading, mutate } = useSWR(['admin-agency-rates', agency.id] as const, ([, id]) =>
    AdminCommissionRateService.listAgencyRates(id),
  );
  const today = kstToday();
  const rates = useMemo(() => sortVersionsDesc(data ?? []), [data]);
  const statuses = useMemo(() => versionStatuses(rates, today), [rates, today]);
  const [notice, setNotice] = useState('');

  const columns: DataTableColumn<SalesAgencyRate>[] = [
    {
      key: 'effectiveFrom',
      header: '적용 시작일',
      width: '150px',
      cell: (rate) => (
        <EffectiveFromCell effectiveFrom={rate.effectiveFrom} revision={rate.revision} status={statuses.get(rate.id)} />
      ),
    },
    { key: 'rate', header: '요율', width: '100px', cell: (rate) => <span className="font-mono">{formatRate(rate.rate)}</span> },
    {
      key: 'reason',
      header: '사유 · 등록',
      cell: (rate) => <ReasonCell reason={rate.reason} createdAt={rate.createdAt} />,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-brand-black">
        {agency.name} <AgencyStatusBadge status={agency.status} />
      </p>
      <SuccessMessage message={notice} />
      {error && !data ? (
        <QueryError error={error} fallback="대행사 요율을 불러오지 못했습니다." onRetry={() => void mutate()} />
      ) : (
        <DataTable
          columns={columns}
          rows={rates}
          rowKey={(rate) => rate.id}
          loading={isLoading}
          empty={
            <EmptyState
              title="등록된 요율이 없습니다."
              description="요율이 없으면 이 대행사 판매분의 수수료는 정산 보류가 됩니다."
            />
          }
        />
      )}
      {data && canEdit && (
        <AgencyRateForm
          agencyId={agency.id}
          onCreated={async (message) => {
            setNotice(message);
            await mutate();
          }}
        />
      )}
    </div>
  );
}

function AgencyRateForm({
  agencyId,
  onCreated,
}: {
  agencyId: string;
  onCreated: (message: string) => void | Promise<void>;
}) {
  const today = kstToday();
  const schema = useMemo(() => salesAgencyRateFormSchema(today), [today]);
  const [serverError, setServerError] = useState('');
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SalesAgencyRateFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { rate: '', effectiveFrom: '', reason: '' },
  });

  const onSubmit = async (values: SalesAgencyRateFormValues) => {
    setServerError('');
    try {
      const input = toSalesAgencyRateInput(values);
      await AdminCommissionRateService.createAgencyRate(agencyId, input);
      reset({ rate: '', effectiveFrom: '', reason: '' });
      await onCreated(`${input.effectiveFrom}부터 ${formatRate(input.rate)}로 등록했습니다.`);
    } catch (e) {
      setServerError(errorText(e, '대행사 요율을 등록하지 못했습니다.'));
    }
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="flex flex-col gap-4 rounded-lg border border-brand-gray-200 bg-white p-4"
    >
      <h3 className="text-sm font-bold text-brand-black">새 요율 등록</h3>
      <FormError message={serverError} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <UnitField id="agency-rate" label="요율" unit="%" error={errors.rate?.message} {...register('rate')} />
        <EffectiveFromField
          id="agency-rate-effective-from"
          kind="AGENCY_RATE"
          today={today}
          error={errors.effectiveFrom?.message}
          {...register('effectiveFrom')}
        />
        <ReasonField id="agency-rate-reason" error={errors.reason?.message} {...register('reason')} />
      </div>
      <FormActions submitting={isSubmitting} label="요율 등록" />
    </form>
  );
}
