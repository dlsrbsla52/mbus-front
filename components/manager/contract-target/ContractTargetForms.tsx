'use client';

import { useId, useState, type FormEvent } from 'react';
import Drawer from '@/components/common/Drawer';
import FormField, { TextInput, Textarea } from '@/components/common/FormField';
import { useContractTargets, useDebouncedValue } from '@/hooks/manager/contract-target/useContractTargets';
import { AdminContractTargetService } from '@/lib/api/admin/contract-target';
import {
  CONTRACT_TARGET_STATUS_LABEL,
  type ContractTarget,
  type ContractTargetStatus,
} from '@/lib/api/contract-target-model';
import {
  BUSINESS_NO_LENGTH,
  CONTRACT_TARGET_ADDRESS_MAX_LENGTH,
  CONTRACT_TARGET_MEMO_MAX_LENGTH,
  CONTRACT_TARGET_NAME_MAX_LENGTH,
  similarContractTargets,
  toContractTargetInput,
  validateContractTargetForm,
  type ContractTargetFormErrors,
  type ContractTargetFormValues,
} from '@/lib/contract-target/form';
import { FormError, errorText, primaryButton, rowActionButton, secondaryButton } from '../sales/shared';

const BADGE = 'inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold';
const STATUS_BADGE: Record<ContractTargetStatus, string> = {
  ACTIVE: 'bg-success-soft text-success-strong',
  INACTIVE: 'bg-brand-gray-100 text-brand-gray-600',
};

export function ContractTargetStatusBadge({ status }: { status: ContractTargetStatus }) {
  return (
    <span className={`${BADGE} ${STATUS_BADGE[status] ?? STATUS_BADGE.INACTIVE}`}>
      {CONTRACT_TARGET_STATUS_LABEL[status] ?? status}
    </span>
  );
}

export const EMPTY_CONTRACT_TARGET_FORM: ContractTargetFormValues = { name: '', businessNo: '', address: '', memo: '' };

const FIELD_ORDER: (keyof ContractTargetFormValues)[] = ['name', 'businessNo', 'address', 'memo'];

/** 오류가 난 첫 칸으로 포커스를 옮긴다. */
export function focusFirstError(formId: string, errors: ContractTargetFormErrors) {
  const field = FIELD_ORDER.find((name) => errors[name]);
  if (field) document.getElementById(`${formId}-${field}`)?.focus();
}

/** 등록·수정 폼이 함께 쓰는 네 칸. 칸 id는 `${formId}-이름`이다. */
export function ContractTargetFields({
  formId,
  values,
  errors,
  onChange,
}: {
  formId: string;
  values: ContractTargetFormValues;
  errors: ContractTargetFormErrors;
  onChange: (values: ContractTargetFormValues) => void;
}) {
  const set = (name: keyof ContractTargetFormValues) => (value: string) => onChange({ ...values, [name]: value });
  return (
    <>
      <FormField
        label="이름"
        htmlFor={`${formId}-name`}
        required
        error={errors.name}
        hint="병원 이름 등. 같은 이름도 따로 등록되니 주소나 사업자등록번호로 구분하세요."
      >
        <TextInput
          id={`${formId}-name`}
          value={values.name}
          maxLength={CONTRACT_TARGET_NAME_MAX_LENGTH}
          autoComplete="off"
          onChange={(event) => set('name')(event.target.value)}
        />
      </FormField>
      <FormField
        label="사업자등록번호"
        htmlFor={`${formId}-businessNo`}
        error={errors.businessNo}
        hint={`비워도 됩니다. 숫자 ${BUSINESS_NO_LENGTH}자리이고 하이픈(-)은 빼고 저장합니다.`}
      >
        <TextInput
          id={`${formId}-businessNo`}
          value={values.businessNo}
          inputMode="numeric"
          maxLength={20}
          autoComplete="off"
          placeholder="000-00-00000"
          className="tabular-nums"
          onChange={(event) => set('businessNo')(event.target.value)}
        />
      </FormField>
      <FormField
        label="주소"
        htmlFor={`${formId}-address`}
        error={errors.address}
        hint={`비워도 됩니다. ${CONTRACT_TARGET_ADDRESS_MAX_LENGTH}자까지`}
      >
        <TextInput
          id={`${formId}-address`}
          value={values.address}
          maxLength={CONTRACT_TARGET_ADDRESS_MAX_LENGTH}
          autoComplete="off"
          onChange={(event) => set('address')(event.target.value)}
        />
      </FormField>
      <FormField
        label="메모"
        htmlFor={`${formId}-memo`}
        error={errors.memo}
        hint={`${values.memo.trim().length}/${CONTRACT_TARGET_MEMO_MAX_LENGTH}자`}
      >
        <Textarea
          id={`${formId}-memo`}
          rows={3}
          value={values.memo}
          onChange={(event) => set('memo')(event.target.value)}
        />
      </FormField>
    </>
  );
}

/** 사업자등록번호·주소를 한 줄로. 이름이 같은 대상을 구분하는 데 쓴다. */
export function ContractTargetMeta({ target }: { target: Pick<ContractTarget, 'businessNo' | 'address'> }) {
  const parts = [target.businessNo, target.address].filter(Boolean);
  if (parts.length === 0) return <span className="text-xs text-brand-gray-500">사업자등록번호·주소 없음</span>;
  return <span className="break-words text-xs text-brand-gray-600">{parts.join(' · ')}</span>;
}

/**
 * 적은 이름과 비슷한 기존 대상. 같은 대상을 두 번 등록하지 않도록 보여 줄 뿐 등록을 막지 않는다.
 * 사용 중인 대상만 서버에서 이름으로 찾은 뒤 공백·영문 대소문자를 무시하고 견준다(`similarContractTargets`).
 */
function SimilarTargets({
  name,
  useLabel,
  onUse,
}: {
  name: string;
  useLabel: string;
  onUse: (target: ContractTarget) => void;
}) {
  const keyword = useDebouncedValue(name.trim());
  const { data } = useContractTargets(keyword ? { keyword, status: 'ACTIVE', size: 20 } : null);
  const similar = keyword && data ? similarContractTargets(keyword, data.content) : [];

  return (
    <div aria-live="polite" className="flex flex-col gap-2">
      {similar.length > 0 && (
        <>
          <h3 className="text-sm font-bold text-brand-black">
            비슷한 이름의 계약 대상 {similar.length}곳
          </h3>
          <p className="text-xs text-brand-gray-600">
            같은 대상이면 새로 등록하지 말고 {useLabel}를 누르세요. 다른 대상이면 그대로 등록하면 됩니다.
          </p>
          <ul className="flex flex-col divide-y divide-brand-gray-100 rounded-md border border-brand-gray-200">
            {similar.map((target) => (
              <li key={target.id} className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold text-brand-black">{target.name}</p>
                  <ContractTargetMeta target={target} />
                </div>
                <button
                  type="button"
                  onClick={() => onUse(target)}
                  aria-label={`${target.name} ${useLabel}`}
                  className={`${rowActionButton} shrink-0 text-brand-blue hover:bg-brand-blue-soft`}
                >
                  {useLabel}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/**
 * 계약 대상 등록 드로어. 계약 대상 화면과 승인 드로어(겹쳐 연다)가 함께 쓴다.
 * 이름을 적으면 비슷한 기존 대상을 보여 주고 `useLabel` 버튼으로 그 대상을 쓰게 한다.
 */
export function ContractTargetCreateDrawer({
  initialName = '',
  useLabel,
  onClose,
  onCreated,
  onUseExisting,
}: {
  initialName?: string;
  /** 비슷한 대상을 고르는 버튼 글자. */
  useLabel: string;
  onClose: () => void;
  onCreated: (target: ContractTarget) => void | Promise<void>;
  onUseExisting: (target: ContractTarget) => void;
}) {
  const formId = useId();
  const [values, setValues] = useState<ContractTargetFormValues>({ ...EMPTY_CONTRACT_TARGET_FORM, name: initialName });
  const [errors, setErrors] = useState<ContractTargetFormErrors>({});
  const [checked, setChecked] = useState(false);
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const change = (next: ContractTargetFormValues) => {
    setValues(next);
    if (checked) setErrors(validateContractTargetForm(next));
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // 승인 드로어의 폼 안에서 겹쳐 열면 React 이벤트가 포털을 넘어 바깥 폼까지 올라간다.
    event.stopPropagation();
    const invalid = validateContractTargetForm(values);
    setChecked(true);
    setErrors(invalid);
    if (Object.keys(invalid).length > 0) {
      focusFirstError(formId, invalid);
      return;
    }
    setServerError('');
    setSubmitting(true);
    try {
      await onCreated(await AdminContractTargetService.create(toContractTargetInput(values)));
    } catch (e) {
      setServerError(errorText(e, '계약 대상을 등록하지 못했습니다.'));
      setSubmitting(false);
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      size="md"
      busy={submitting}
      title="계약 대상 등록"
      description="가부킹 완료와 계약서에 쓰는 계약 대상(병원 등)입니다. 정산할 때 같은 대상의 계약을 합산합니다."
      footer={
        <>
          <button type="button" onClick={onClose} disabled={submitting} className={secondaryButton}>
            취소
          </button>
          <button type="submit" form={formId} disabled={submitting} className={primaryButton}>
            {submitting ? '등록 중…' : '등록'}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <FormError message={serverError} />
        <ContractTargetFields formId={formId} values={values} errors={errors} onChange={change} />
      </form>
      <div className="mt-6">
        <SimilarTargets name={values.name} useLabel={useLabel} onUse={onUseExisting} />
      </div>
    </Drawer>
  );
}
