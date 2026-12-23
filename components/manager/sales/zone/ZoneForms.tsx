'use client';

import { useId, useMemo, useState, type FormEvent } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import Drawer from '@/components/common/Drawer';
import FormField, { Select, TextInput } from '@/components/common/FormField';
import SkeletonBlock from '@/components/common/Skeleton';
import { useSidoRegions, useSigunguRegions } from '@/hooks/manager/sales/useRegions';
import { useSalesAgencies } from '@/hooks/manager/sales/useSalesPolicy';
import { AdminSalesZoneService } from '@/lib/api/admin/zone';
import { isValidLocalDate, kstToday } from '@/lib/api/date-serializer';
import {
  ZONE_TYPES,
  ZONE_TYPE_LABEL,
  type SalesZone,
  type SalesZoneCreateInput,
  type SalesZoneDistrict,
  type ZoneType,
} from '@/lib/api/zone-model';
import {
  MAX_REGION_CODES,
  ZONE_NAME_MAX_LENGTH,
  createSalesZoneSchema,
  createZoneRenameSchema,
  districtRemoval,
  toZoneDistrictsInput,
  validateZoneDistrictForm,
  zoneFieldError,
  type SalesZoneFormValues,
  type ZoneDistrictFormErrors,
  type ZoneDistrictFormValues,
} from '@/lib/sales/zone-form';
import { FormError, QueryError, errorText, primaryButton, secondaryButton } from '../shared';

/** 구역은 부킹을 막지 않고 요율을 가르는 기준이다(파트너는 모든 지역을 부킹할 수 있다). */
const ZONE_TYPE_HINT: Record<ZoneType, string> = {
  PARTNER: '선택한 파트너의 요율 기준이 되는 구역입니다.',
  STAFF: '직원이 맡는 구역입니다.',
  COMMON: '모든 파트너에 공통으로 쓰는 요율 기준 구역입니다.',
};

/** 구역 만들기 드로어. 만든 구역을 돌려줘 바로 상세(지역 넣기)를 열 수 있게 한다. */
export function ZoneCreateDrawer({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (zone: SalesZone) => void | Promise<void>;
}) {
  const formId = useId();
  const schema = useMemo(() => createSalesZoneSchema(), []);
  const agencies = useSalesAgencies();
  const [serverError, setServerError] = useState('');
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SalesZoneFormValues, unknown, SalesZoneCreateInput>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', zoneType: 'PARTNER', agencyId: '' },
  });
  const zoneType = useWatch({ control, name: 'zoneType' });

  const onSubmit = async (input: SalesZoneCreateInput) => {
    setServerError('');
    try {
      await onCreated(await AdminSalesZoneService.create(input));
    } catch (e) {
      const fieldError = zoneFieldError(e);
      // 파트너 칸은 파트너 구역일 때만 보이므로, 칸이 없으면 폼 위에 보인다.
      if (fieldError?.field === 'name' || (fieldError?.field === 'agencyId' && input.zoneType === 'PARTNER')) {
        setError(fieldError.field, { message: fieldError.message }, { shouldFocus: true });
      } else {
        setServerError(errorText(e, '판매 구역을 만들지 못했습니다.'));
      }
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      size="md"
      busy={isSubmitting}
      title="구역 만들기"
      description="구역을 만든 뒤 상세에서 지역을 넣습니다."
      footer={
        <>
          <button type="button" onClick={onClose} disabled={isSubmitting} className={secondaryButton}>
            취소
          </button>
          <button type="submit" form={formId} disabled={isSubmitting} className={primaryButton}>
            {isSubmitting ? '만드는 중…' : '만들기'}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <FormError message={serverError} />
        <FormField label="구역 이름" htmlFor={`${formId}-name`} required error={errors.name?.message}>
          <TextInput id={`${formId}-name`} maxLength={ZONE_NAME_MAX_LENGTH} autoComplete="off" {...register('name')} />
        </FormField>
        <FormField
          label="종류"
          htmlFor={`${formId}-type`}
          required
          error={errors.zoneType?.message}
          hint={`${ZONE_TYPE_HINT[zoneType]} 종류는 만든 뒤에 바꿀 수 없습니다.`}
        >
          <Select id={`${formId}-type`} {...register('zoneType')}>
            {ZONE_TYPES.map((type) => (
              <option key={type} value={type}>
                {ZONE_TYPE_LABEL[type]}
              </option>
            ))}
          </Select>
        </FormField>
        {zoneType === 'PARTNER' && (
          <>
            {agencies.error && (
              <QueryError
                error={agencies.error}
                fallback="파트너 목록을 불러오지 못했습니다."
                onRetry={() => void agencies.mutate()}
              />
            )}
            <FormField label="파트너" htmlFor={`${formId}-agency`} required error={errors.agencyId?.message}>
              <Select id={`${formId}-agency`} {...register('agencyId')}>
                <option value="">{agencies.data || agencies.error ? '선택하세요' : '불러오는 중…'}</option>
                {agencies.data?.map((agency) => (
                  <option key={agency.id} value={agency.id}>
                    {agency.name}
                    {agency.status === 'INACTIVE' ? ' (거래 중지)' : ''}
                  </option>
                ))}
              </Select>
            </FormField>
          </>
        )}
      </form>
    </Drawer>
  );
}

interface FormProps {
  formId: string;
  zoneId: string;
  onSubmittingChange: (submitting: boolean) => void;
  onDone: (message: string) => void | Promise<void>;
}

/** 구역 이름 바꾸기 폼(구역 상세 드로어 안). 실행 줄은 드로어가 `formId` 로 잇는다. */
export function ZoneRenameForm({ formId, zoneId, name, onSubmittingChange, onDone }: FormProps & { name: string }) {
  const schema = useMemo(() => createZoneRenameSchema(), []);
  const [serverError, setServerError] = useState('');
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<{ name: string }>({ resolver: zodResolver(schema), defaultValues: { name } });

  const onSubmit = async (values: { name: string }) => {
    setServerError('');
    onSubmittingChange(true);
    try {
      const zone = await AdminSalesZoneService.rename(zoneId, values.name);
      await onDone(`구역 이름을 바꿨습니다: ${zone.name}`);
    } catch (e) {
      const fieldError = zoneFieldError(e);
      if (fieldError?.field === 'name') setError('name', { message: fieldError.message }, { shouldFocus: true });
      else setServerError(errorText(e, '구역 이름을 바꾸지 못했습니다.'));
    } finally {
      onSubmittingChange(false);
    }
  };

  return (
    <form id={formId} onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      <FormError message={serverError} />
      <FormField label="구역 이름" htmlFor={`${formId}-name`} required error={errors.name?.message}>
        <TextInput id={`${formId}-name`} maxLength={ZONE_NAME_MAX_LENGTH} autoComplete="off" {...register('name')} />
      </FormField>
    </form>
  );
}

/** 지역 넣기 폼. 시도 전체 또는 그 시도의 시군구 여러 곳을 한 번에 넣는다. 검사와 변환은 `lib/sales/zone-form.ts` 가 한다. */
export function ZoneDistrictAddForm({ formId, zoneId, onSubmittingChange, onDone }: FormProps) {
  const [values, setValues] = useState<ZoneDistrictFormValues>({
    sidoCode: '',
    wholeSido: false,
    sigunguCodes: [],
    effectiveFrom: kstToday(),
  });
  const [errors, setErrors] = useState<ZoneDistrictFormErrors>({});
  const [serverError, setServerError] = useState('');
  const sidos = useSidoRegions();

  const change = (patch: Partial<ZoneDistrictFormValues>) => {
    setValues((current) => ({ ...current, ...patch }));
    setErrors({});
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setServerError('');
    const issues = validateZoneDistrictForm(values);
    setErrors(issues);
    if (Object.keys(issues).length > 0) return;
    onSubmittingChange(true);
    try {
      const input = toZoneDistrictsInput(values);
      await AdminSalesZoneService.addDistricts(zoneId, input);
      await onDone(`지역 ${input.regionCodes.length}곳을 넣었습니다. ${input.effectiveFrom}부터 적용됩니다.`);
    } catch (e) {
      const fieldError = zoneFieldError(e);
      if (fieldError?.field === 'regionCodes') {
        setErrors({ [values.wholeSido ? 'sidoCode' : 'sigunguCodes']: fieldError.message });
      } else {
        setServerError(errorText(e, '지역을 넣지 못했습니다.'));
      }
    } finally {
      onSubmittingChange(false);
    }
  };

  return (
    <form id={formId} onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-4" noValidate>
      <FormError message={serverError} />
      {sidos.error && (
        <QueryError error={sidos.error} fallback="시/도 목록을 불러오지 못했습니다." onRetry={() => void sidos.mutate()} />
      )}
      <FormField label="시/도" htmlFor={`${formId}-sido`} required error={errors.sidoCode}>
        <Select
          id={`${formId}-sido`}
          value={values.sidoCode}
          disabled={!sidos.data}
          onChange={(event) => change({ sidoCode: event.target.value, sigunguCodes: [] })}
        >
          <option value="">{sidos.data ? '시/도 선택' : sidos.error ? '목록을 불러오지 못함' : '불러오는 중…'}</option>
          {sidos.data?.map((region) => (
            <option key={region.code} value={region.code}>
              {region.name}
            </option>
          ))}
        </Select>
      </FormField>
      <label className="flex items-center gap-2 text-sm text-brand-black">
        <input
          type="checkbox"
          checked={values.wholeSido}
          onChange={(event) => change({ wholeSido: event.target.checked })}
          className="h-4 w-4 rounded border-brand-gray-300 focus:ring-2 focus:ring-brand-blue"
        />
        시/도 전체를 넣습니다
      </label>
      {!values.wholeSido && (
        <SigunguPicker
          sidoCode={values.sidoCode}
          selected={values.sigunguCodes}
          error={errors.sigunguCodes}
          onChange={(sigunguCodes) => change({ sigunguCodes })}
        />
      )}
      <FormField
        label="적용 시작일"
        htmlFor={`${formId}-effective-from`}
        required
        error={errors.effectiveFrom}
        hint="이날부터 구역이 적용됩니다. 지난 날짜도 넣을 수 있습니다."
      >
        <TextInput
          id={`${formId}-effective-from`}
          type="date"
          max="9999-12-31"
          value={values.effectiveFrom}
          onChange={(event) => change({ effectiveFrom: event.target.value })}
          className="tabular-nums"
        />
      </FormField>
    </form>
  );
}

/** 시도 하나의 시군구를 여러 곳 고르는 목록. */
function SigunguPicker({
  sidoCode,
  selected,
  error,
  onChange,
}: {
  sidoCode: string;
  selected: readonly string[];
  error?: string;
  onChange: (codes: string[]) => void;
}) {
  const sigungus = useSigunguRegions(sidoCode);
  const descriptionId = useId();
  const errorId = useId();
  const toggle = (code: string) =>
    onChange(selected.includes(code) ? selected.filter((item) => item !== code) : [...selected, code]);

  return (
    <fieldset aria-describedby={error ? `${descriptionId} ${errorId}` : descriptionId} className="min-w-0">
      <legend className="text-sm font-semibold text-brand-black">
        시군구
        <span className="ml-1 text-danger" aria-hidden="true">
          *
        </span>
      </legend>
      <p id={descriptionId} className="mt-0.5 text-xs text-brand-gray-500">
        한 번에 {MAX_REGION_CODES}곳까지 넣습니다. 시와 그 안의 구는 겹치므로 하나만 선택하세요.
        {selected.length > 0 && <strong className="ml-1 tabular-nums text-brand-black">{selected.length}곳 선택</strong>}
      </p>
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
      <div className="mt-2">
        {!sidoCode ? (
          <p className="text-sm text-brand-gray-500">시/도를 먼저 선택하세요.</p>
        ) : sigungus.error && !sigungus.data ? (
          <QueryError
            error={sigungus.error}
            fallback="시군구 목록을 불러오지 못했습니다."
            onRetry={() => void sigungus.mutate()}
          />
        ) : !sigungus.data ? (
          <SkeletonBlock lines={4} label="시군구 불러오는 중" />
        ) : (
          <ul
            className={`grid max-h-72 grid-cols-2 gap-x-3 gap-y-1 overflow-y-auto rounded-md border p-3 sm:grid-cols-3 ${
              error ? 'border-danger' : 'border-brand-gray-200'
            }`}
          >
            {sigungus.data.map((region) => (
              <li key={region.code}>
                <label className="flex items-center gap-2 py-0.5 text-sm text-brand-black">
                  <input
                    type="checkbox"
                    checked={selected.includes(region.code)}
                    onChange={() => toggle(region.code)}
                    className="h-4 w-4 shrink-0 rounded border-brand-gray-300 focus:ring-2 focus:ring-brand-blue"
                  />
                  {region.name}
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
    </fieldset>
  );
}

/** 지역 빼기 폼. 마지막 적용일에 따라 그날까지 적용하거나 배정을 지우므로, 어느 쪽인지 알리고 한 번 더 확인받는다. */
export function ZoneDistrictRemoveForm({
  formId,
  zoneId,
  district,
  label,
  onSubmittingChange,
  onDone,
}: FormProps & { district: SalesZoneDistrict; label: string }) {
  const [effectiveTo, setEffectiveTo] = useState(kstToday());
  const [dateError, setDateError] = useState('');
  const [serverError, setServerError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const dateValid = isValidLocalDate(effectiveTo);
  const deleting = dateValid && districtRemoval(district.effectiveFrom, effectiveTo) === 'DELETE';

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    setServerError('');
    if (dateValid) setConfirming(true);
    else setDateError('마지막 적용일을 입력하세요.');
  };

  const onConfirm = async () => {
    setSaving(true);
    onSubmittingChange(true);
    try {
      await AdminSalesZoneService.removeDistrict(zoneId, district.id, effectiveTo);
      await onDone(deleting ? `배정을 지웠습니다: ${label}` : `${effectiveTo}까지 적용하고 뺍니다: ${label}`);
    } catch (e) {
      setServerError(errorText(e, '지역을 빼지 못했습니다.'));
    } finally {
      setConfirming(false);
      setSaving(false);
      onSubmittingChange(false);
    }
  };

  return (
    <>
      <form id={formId} onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <FormError message={serverError} />
        <p className="text-sm font-semibold text-brand-black">
          {label} <span className="font-normal tabular-nums text-brand-gray-500">{district.effectiveFrom}부터 적용</span>
        </p>
        <FormField
          label="마지막 적용일"
          htmlFor={`${formId}-effective-to`}
          required
          error={dateError}
          hint={
            deleting
              ? '적용 시작일보다 앞이라 배정을 지웁니다.'
              : '이날까지 적용하고 다음 날부터 구역에서 빠집니다. 적용 시작일보다 앞이면 배정을 지웁니다.'
          }
        >
          <TextInput
            id={`${formId}-effective-to`}
            type="date"
            max="9999-12-31"
            value={effectiveTo}
            onChange={(event) => {
              setDateError('');
              setEffectiveTo(event.target.value);
            }}
            className="tabular-nums"
          />
        </FormField>
      </form>
      <ConfirmDialog
        open={confirming}
        tone="danger"
        title={deleting ? '배정 지우기' : '지역 빼기'}
        message={
          deleting
            ? `${label} 배정을 지울까요? 되돌릴 수 없습니다.`
            : `${label} 지역을 ${effectiveTo}까지만 적용할까요? 다음 날부터 이 구역에서 빠집니다.`
        }
        confirmLabel={deleting ? '지우기' : '빼기'}
        busy={saving}
        onConfirm={() => void onConfirm()}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}
