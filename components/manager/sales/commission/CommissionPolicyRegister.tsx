'use client';

import { useId, useMemo, type ReactNode } from 'react';
import { useForm, useWatch, type FieldErrors, type FieldPath, type UseFormRegisterReturn } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRegionLookup } from '@/hooks/manager/sales/useRegions';
import { AdminCommissionRateService } from '@/lib/api/admin/commission-rate';
import { kstToday } from '@/lib/api/date-serializer';
import {
  POLICY_AREA_LABEL,
  type CommissionPolicyVersions,
  type CommissionPolicyVersionsInput,
  type CommissionRateTable,
  type PolicyArea,
  type PremiumDistrictVersion,
  type Versioned,
  type VersionListView,
} from '@/lib/api/sales-model';
import { policyVersionErrors } from '@/lib/sales/policy-errors';
import {
  LOW_TIER_COUNT_MAX,
  commissionPolicyFormDefaults,
  commissionPolicyFormSchema,
  type CommissionPolicyFormValues,
} from '@/lib/sales/validation';
import { policyVersionComparisons } from '@/lib/sales/version-compare';
import RegisterDrawer, { useRegisterFlow } from '../version/RegisterDrawer';
import { Notice } from '../version/VersionCompare';
import { EffectiveFromField, NumberField, ReasonField } from '../version/fields';
import { FormError } from '../shared';
import DistrictEditor from './DistrictEditor';
import PolicyCompare from './PolicyCompare';

type Values = CommissionPolicyFormValues;

/** 영역마다 지금까지의 판(비교 기준과 미리 채울 값). */
export interface PolicyAreaViews {
  incentive: VersionListView<CommissionRateTable>;
  salaried: VersionListView<CommissionRateTable>;
  premiumDistricts: VersionListView<PremiumDistrictVersion>;
}

/**
 * 요율 판 묶음 등록 드로어(인센티브형 요율표·급여형 요율표·할증 자치구). 공통 시작일·사유에 켠 영역만 담아
 * 한 번에 등록하고(모두 저장되거나 하나도 저장되지 않는다), 확인 단계에서 영역마다 기준 판과 견준다.
 * 하나만 켜면 그 판 하나를 등록하는 것과 같다. 마스터 관리자만 연다.
 */
export default function CommissionPolicyRegister({
  initialAreas,
  views,
  onClose,
  onRegistered,
}: {
  /** 처음 켤 영역. 비어 있으면 모두 꺼진 채로 연다. */
  initialAreas: readonly PolicyArea[];
  views: PolicyAreaViews;
  onClose: () => void;
  onRegistered: (result: CommissionPolicyVersions) => void | Promise<void>;
}) {
  const today = kstToday();
  const formId = useId();
  const schema = useMemo(() => commissionPolicyFormSchema(today), [today]);
  const flow = useRegisterFlow<CommissionPolicyVersionsInput>();
  const { labelOf } = useRegionLookup();
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<Values, unknown, CommissionPolicyVersionsInput>({
    resolver: zodResolver(schema),
    defaultValues: commissionPolicyFormDefaults(
      {
        incentive: views.incentive.latest,
        salaried: views.salaried.latest,
        premiumDistricts: views.premiumDistricts.latest,
      },
      initialAreas,
    ),
  });
  const [incentiveOn, salariedOn, districtsOn] = useWatch({
    control,
    name: ['incentive.enabled', 'salaried.enabled', 'premiumDistricts.enabled'],
  });
  const noneEnabled = !incentiveOn && !salariedOn && !districtsOn;
  // 아무 영역도 켜지 않은 거절은 폼 칸이 아니라 `areas` 경로로 온다.
  const areasError = (errors as FieldErrors<{ areas: string }>).areas?.message;

  const onSubmit = async () => {
    const created: { value: CommissionPolicyVersions | null } = { value: null };
    const ok = await flow.submit(
      async (input) => {
        created.value = await AdminCommissionRateService.createPolicyVersions(input);
      },
      {
        fallback: '수수료율을 등록하지 못했습니다.',
        handleError: (error) => {
          const { fields, general } = policyVersionErrors(error, '수수료율을 등록하지 못했습니다.');
          if (fields.length === 0) return false;
          // 칸이 정해진 거절은 입력 단계로 돌아가 그 칸(또는 자치구 표)에 단다.
          flow.back();
          for (const field of fields) {
            setError(field.path as FieldPath<Values>, { type: 'server', message: field.message });
          }
          if (general) setError('root.server', { type: 'server', message: general });
          return true;
        },
      },
    );
    if (ok && created.value) await onRegistered(created.value);
  };

  return (
    <RegisterDrawer
      open
      onClose={onClose}
      size="xl"
      title="수수료율 변경 등록"
      description="선택한 항목을 같은 시작일·사유로 함께 등록합니다. 하나만 선택하면 그 항목만 등록합니다."
      flow={flow}
      formId={formId}
      nextDisabled={noneEnabled}
      onSubmit={() => void onSubmit()}
      confirm={(draft) => (
        <PolicyCompare
          draft={draft}
          comparisons={policyVersionComparisons(
            draft,
            {
              incentive: views.incentive.versions,
              salaried: views.salaried.versions,
              premiumDistricts: views.premiumDistricts.versions,
            },
            labelOf,
          )}
        />
      )}
      form={
        <form id={formId} onSubmit={handleSubmit(flow.next)} className="flex flex-col gap-5" noValidate>
          <FormError message={errors.root?.server?.message ?? ''} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <EffectiveFromField
              id={`${formId}-effective-from`}
              kind="COMMISSION_RATE_TABLE"
              today={today}
              error={errors.effectiveFrom?.message}
              {...register('effectiveFrom')}
            />
            <ReasonField id={`${formId}-reason`} label="변경 사유(공통)" error={errors.reason?.message} {...register('reason')} />
          </div>

          {(noneEnabled || areasError) && (
            <Notice tone={areasError ? 'danger' : 'info'}>변경할 항목을 하나 이상 선택하세요. 선택한 항목만 함께 등록합니다.</Notice>
          )}

          <AreaCard
            title={POLICY_AREA_LABEL.incentive}
            description="우대 지역이 아닌 정류장에 기본 수수료율, 우대 지역 정류장에 우대 지역 수수료율을 씁니다."
            enabled={incentiveOn}
            toggle={register('incentive.enabled')}
            current={views.incentive.current}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <NumberField
                id={`${formId}-incentive-base`}
                label="기본 수수료율"
                unit="%"
                decimal
                error={errors.incentive?.baseRate?.message}
                {...register('incentive.baseRate')}
              />
              <NumberField
                id={`${formId}-incentive-premium`}
                label="우대 지역 수수료율"
                unit="%"
                decimal
                error={errors.incentive?.premiumRate?.message}
                {...register('incentive.premiumRate')}
              />
            </div>
          </AreaCard>

          <AreaCard
            title={POLICY_AREA_LABEL.salaried}
            description="한 달 판매 정류장을 금액이 낮은 순으로 세워 기준 개수까지와 그 초과분에 서로 다른 수수료율을 줍니다."
            enabled={salariedOn}
            toggle={register('salaried.enabled')}
            current={views.salaried.current}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <NumberField
                id={`${formId}-salaried-count`}
                label="기준 개수"
                unit="개"
                error={errors.salaried?.lowTierCount?.message}
                hint={`0~${LOW_TIER_COUNT_MAX}`}
                {...register('salaried.lowTierCount')}
              />
              <NumberField
                id={`${formId}-salaried-low`}
                label="기준 개수까지 수수료율"
                unit="%"
                decimal
                error={errors.salaried?.lowTierRate?.message}
                {...register('salaried.lowTierRate')}
              />
              <NumberField
                id={`${formId}-salaried-base`}
                label="기준 개수 초과 수수료율"
                unit="%"
                decimal
                error={errors.salaried?.baseRate?.message}
                {...register('salaried.baseRate')}
              />
              <NumberField
                id={`${formId}-salaried-premium`}
                label="우대 지역 수수료율"
                unit="%"
                decimal
                error={errors.salaried?.premiumRate?.message}
                {...register('salaried.premiumRate')}
              />
              <label className="flex items-start gap-2 text-sm text-brand-black sm:col-span-2">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-brand-gray-300 focus:ring-2 focus:ring-brand-blue"
                  {...register('salaried.premiumCountsTowardTier')}
                />
                <span>
                  우대 지역 정류장도 기준 개수 계산에 포함합니다.
                  <span className="block text-xs text-brand-gray-500">끄면 우대 지역 정류장은 늘 우대 지역 수수료율이고 개수 계산에서 제외합니다.</span>
                </span>
              </label>
            </div>
          </AreaCard>

          <AreaCard
            title={POLICY_AREA_LABEL.premiumDistricts}
            description="수수료율표의 우대 지역 수수료율을 쓰는 시군구 목록 전체입니다. 빈 목록은 그날부터 우대 지역이 없다는 뜻입니다."
            enabled={districtsOn}
            toggle={register('premiumDistricts.enabled')}
            current={views.premiumDistricts.current}
          >
            <DistrictEditor control={control} setValue={setValue} errors={errors} />
          </AreaCard>
        </form>
      }
    />
  );
}

/** 묶음의 영역 하나. "이 항목 변경"을 켜야 칸이 열리고 요청에 들어간다. 끄면 지금 판이 그대로 쓰인다. */
function AreaCard({
  title,
  description,
  enabled,
  toggle,
  current,
  children,
}: {
  title: string;
  description: string;
  enabled: boolean;
  toggle: UseFormRegisterReturn;
  current: Versioned | null;
  children: ReactNode;
}) {
  const descriptionId = useId();
  return (
    <fieldset
      aria-describedby={descriptionId}
      className={`min-w-0 rounded-lg border p-4 ${enabled ? 'border-brand-blue/40 bg-white' : 'border-brand-gray-200 bg-brand-gray-50'}`}
    >
      <legend className="px-1 text-sm font-bold text-brand-black">{title}</legend>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p id={descriptionId} className="min-w-0 flex-1 text-xs text-brand-gray-500">
          {description}
        </p>
        <label className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-sm font-semibold text-brand-black">
          <input type="checkbox" className="h-4 w-4 rounded border-brand-gray-300 focus:ring-2 focus:ring-brand-blue" {...toggle} />
          이 항목 변경
        </label>
      </div>
      <div hidden={!enabled} className="mt-4">
        {children}
      </div>
      {!enabled && (
        <p className="mt-2 text-xs text-brand-gray-600">
          {current
            ? `변경하지 않습니다. 지금 내용(${current.effectiveFrom}부터)이 그대로 쓰입니다.`
            : '변경하지 않습니다. 지금 적용 중인 내용이 없습니다.'}
        </p>
      )}
    </fieldset>
  );
}
