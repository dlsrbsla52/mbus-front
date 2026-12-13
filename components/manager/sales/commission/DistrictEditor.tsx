'use client';

import type { Ref } from 'react';
import { Controller, useFieldArray, useWatch, type Control, type FieldErrors, type UseFormSetValue } from 'react-hook-form';
import { useSidoRegions, useSigunguRegions } from '@/hooks/manager/sales/useRegions';
import { isSidoCode, takenSigunguCodes, type Region } from '@/lib/api/region-model';
import type { CommissionPolicyVersionsInput } from '@/lib/api/sales-model';
import { PREMIUM_DISTRICT_MAX_COUNT, type CommissionPolicyFormValues } from '@/lib/sales/validation';
import { Notice } from '../version/VersionCompare';
import { CellSelect, EditableTable } from '../version/fields';
import { QueryError } from '../shared';

type Values = CommissionPolicyFormValues;

interface SelectFieldProps {
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  selectRef: Ref<HTMLSelectElement>;
  label: string;
  error?: string;
}

/** 지금 값이 목록에 없으면(예전에 자유 문자열로 저장한 판) 그 값을 그대로 보이는 선택지. 목록을 읽은 뒤에만 "코드 확인 필요". */
function UnknownOption({ value, options }: { value: string; options: readonly Region[] | undefined }) {
  if (!value || options?.some((region) => region.code === value)) return null;
  return <option value={value}>{options ? `${value} (알 수 없는 지역)` : value}</option>;
}

function SidoSelect({ value, onChange, onBlur, selectRef, label, error, sidos }: SelectFieldProps & { sidos: ReturnType<typeof useSidoRegions> }) {
  return (
    <CellSelect
      ref={selectRef}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onBlur={onBlur}
      aria-label={label}
      error={error}
      disabled={!sidos.data}
    >
      <option value="">{sidos.data ? '시/도 선택' : sidos.error ? '목록을 불러오지 못함' : '불러오는 중…'}</option>
      <UnknownOption value={value} options={sidos.data} />
      {sidos.data?.map((region) => (
        <option key={region.code} value={region.code}>
          {region.name}
        </option>
      ))}
    </CellSelect>
  );
}

function SigunguSelect({
  value,
  onChange,
  onBlur,
  selectRef,
  label,
  error,
  sidoCode,
  taken,
}: SelectFieldProps & { sidoCode: string; taken: ReadonlySet<string> }) {
  const sigungus = useSigunguRegions(sidoCode);
  const placeholder = !sidoCode
    ? '시/도를 먼저 선택하세요'
    : !isSidoCode(sidoCode)
      ? '시/도를 다시 선택하세요'
      : sigungus.error
        ? '목록을 불러오지 못함'
        : sigungus.data
          ? '시군구 선택'
          : '불러오는 중…';
  return (
    <CellSelect
      ref={selectRef}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onBlur={onBlur}
      aria-label={label}
      error={error}
      disabled={!sigungus.data}
    >
      <option value="">{placeholder}</option>
      <UnknownOption value={value} options={sigungus.data} />
      {sigungus.data?.map((region) => (
        <option key={region.code} value={region.code} disabled={taken.has(region.code)}>
          {region.name}
          {taken.has(region.code) ? ' (이미 선택함)' : ''}
        </option>
      ))}
    </CellSelect>
  );
}

/**
 * 할증 자치구 편집 표. 줄마다 시도를 고른 뒤 그 시도의 시군구를 고른다(지역 기준 데이터, 기본 시도는 두지 않는다).
 * 다른 줄이 고른 시군구는 고를 수 없다(백엔드 A0043을 먼저 막는다). 목록을 비우면 "할증 자치구 없음"이라 경고한다.
 */
export default function DistrictEditor({
  control,
  setValue,
  errors,
}: {
  control: Control<Values, unknown, CommissionPolicyVersionsInput>;
  setValue: UseFormSetValue<Values>;
  errors: FieldErrors<Values>;
}) {
  const { fields, append, remove } = useFieldArray({ control, name: 'premiumDistricts.districts' });
  const rows = useWatch({ control, name: 'premiumDistricts.districts' }) ?? [];
  const sidos = useSidoRegions();
  const districtErrors = errors.premiumDistricts?.districts;
  const listError = districtErrors?.root?.message ?? districtErrors?.message;

  return (
    <div className="flex flex-col gap-3">
      {sidos.error && (
        <QueryError error={sidos.error} fallback="시/도 목록을 불러오지 못했습니다." onRetry={() => void sidos.mutate()} />
      )}
      <EditableTable
        legend="우대 지역 목록"
        description={`변경할 때마다 목록 전체를 등록합니다(최대 ${PREMIUM_DISTRICT_MAX_COUNT}곳). 같은 시군구는 한 번만 선택할 수 있습니다.`}
        columns={[{ header: '시/도' }, { header: '시군구' }]}
        rowKeys={fields.map((field) => field.id)}
        rowLabel={(index) => `${index + 1}번째 지역`}
        renderRow={(index) => {
          const rowErrors = districtErrors?.[index];
          return [
            <Controller
              key="sido"
              control={control}
              name={`premiumDistricts.districts.${index}.sidoCode`}
              render={({ field }) => (
                <SidoSelect
                  value={field.value}
                  onChange={(value) => {
                    field.onChange(value);
                    // 시도를 바꾸면 그 시도의 시군구를 다시 고르게 한다.
                    setValue(`premiumDistricts.districts.${index}.sigunguCode`, '', { shouldDirty: true });
                  }}
                  onBlur={field.onBlur}
                  selectRef={field.ref}
                  label={`${index + 1}번째 시/도`}
                  error={rowErrors?.sidoCode?.message}
                  sidos={sidos}
                />
              )}
            />,
            <Controller
              key="sigungu"
              control={control}
              name={`premiumDistricts.districts.${index}.sigunguCode`}
              render={({ field }) => (
                <SigunguSelect
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  selectRef={field.ref}
                  label={`${index + 1}번째 시군구`}
                  error={rowErrors?.sigunguCode?.message}
                  sidoCode={rows[index]?.sidoCode ?? ''}
                  taken={takenSigunguCodes(rows, index)}
                />
              )}
            />,
          ];
        }}
        onAdd={() => append({ sidoCode: '', sigunguCode: '' })}
        onRemove={remove}
        maxRows={PREMIUM_DISTRICT_MAX_COUNT}
        addLabel="지역 추가"
        error={listError}
      />
      {rows.length === 0 && (
        <Notice tone="warning">목록이 비어 있습니다. 이대로 등록하면 그날부터 우대 지역이 없고 모든 정류장에 기본 수수료율을 씁니다.</Notice>
      )}
    </div>
  );
}
