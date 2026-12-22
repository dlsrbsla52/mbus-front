'use client';

import { useId, useState, type FormEvent } from 'react';
import Drawer from '@/components/common/Drawer';
import FormField, { Select } from '@/components/common/FormField';
import SkeletonBlock from '@/components/common/Skeleton';
import { useContractTarget, useRevalidateContractTargets } from '@/hooks/manager/contract-target/useContractTargets';
import { AdminContractTargetService } from '@/lib/api/admin/contract-target';
import {
  CONTRACT_TARGET_STATUSES,
  CONTRACT_TARGET_STATUS_LABEL,
  type ContractTarget,
  type ContractTargetStatus,
} from '@/lib/api/contract-target-model';
import { formatKstDateTime } from '@/lib/api/date-serializer';
import {
  contractTargetFormValues,
  toContractTargetUpdateInput,
  validateContractTargetForm,
  type ContractTargetFormErrors,
} from '@/lib/contract-target/form';
import {
  FormError,
  InfoItem,
  ModeHeading,
  QueryState,
  SuccessMessage,
  errorText,
  primaryButton,
  secondaryButton,
  useModeHeadingFocus,
} from '../sales/shared';
import { ContractTargetFields, ContractTargetStatusBadge, focusFirstError } from './ContractTargetForms';

/** 계약 대상 하나: 값을 보고, "수정"으로 이름·번호·주소·메모·상태를 고친다. 지우지 않고 사용 중지한다. */
export default function ContractTargetDetailDrawer({ targetId, onClose }: { targetId: string; onClose: () => void }) {
  const { data, error, mutate } = useContractTarget(targetId);
  const revalidate = useRevalidateContractTargets();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const formId = useId();
  const bodyRef = useModeHeadingFocus(editing);

  const footer = editing ? (
    <>
      <button type="button" onClick={() => setEditing(false)} disabled={saving} className={secondaryButton}>
        취소
      </button>
      <button type="submit" form={formId} disabled={saving} className={primaryButton}>
        {saving ? '저장 중…' : '저장'}
      </button>
    </>
  ) : (
    <>
      <button type="button" onClick={onClose} className={secondaryButton}>
        닫기
      </button>
      {data && (
        <button
          type="button"
          onClick={() => {
            setNotice('');
            setEditing(true);
          }}
          className={primaryButton}
        >
          수정
        </button>
      )}
    </>
  );

  return (
    <Drawer
      open
      onClose={onClose}
      size="md"
      busy={saving}
      title={
        data ? (
          <span className="flex flex-wrap items-center gap-2">
            {data.name}
            <ContractTargetStatusBadge status={data.status} />
          </span>
        ) : (
          '계약 대상'
        )
      }
      footer={footer}
    >
      <div ref={bodyRef} className="flex flex-col gap-4">
        <SuccessMessage message={notice} />
        <QueryState error={error} hasData={data != null} fallback="계약 대상을 불러오지 못했습니다." onRetry={() => void mutate()}>
          {!data ? (
            <SkeletonBlock lines={6} label="계약 대상 불러오는 중" />
          ) : editing ? (
            <>
              <ModeHeading>정보 수정</ModeHeading>
              <ContractTargetEditForm
                formId={formId}
                target={data}
                onSubmittingChange={setSaving}
                onSaved={async (saved) => {
                  setEditing(false);
                  setNotice(`저장했습니다: ${saved.name}`);
                  await revalidate();
                }}
              />
            </>
          ) : (
            <ContractTargetFacts target={data} />
          )}
        </QueryState>
      </div>
    </Drawer>
  );
}

function ContractTargetFacts({ target }: { target: ContractTarget }) {
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <InfoItem label="이름">
        <span className="break-words">{target.name}</span>
      </InfoItem>
      <InfoItem label="상태">
        <ContractTargetStatusBadge status={target.status} />
      </InfoItem>
      <InfoItem label="사업자등록번호">
        <span className="tabular-nums">{target.businessNo ?? '—'}</span>
      </InfoItem>
      <InfoItem label="등록일시">
        <span className="tabular-nums">{formatKstDateTime(target.createdAt)}</span>
      </InfoItem>
      <div className="sm:col-span-2">
        <InfoItem label="주소">
          <span className="break-words">{target.address ?? '—'}</span>
        </InfoItem>
      </div>
      <div className="sm:col-span-2">
        <InfoItem label="메모">
          <span className="whitespace-pre-line break-words">{target.memo ?? '—'}</span>
        </InfoItem>
      </div>
      <div className="sm:col-span-2">
        <InfoItem label="계약 대상 ID">
          <span className="break-all font-mono text-xs">{target.id}</span>
        </InfoItem>
      </div>
    </dl>
  );
}

function ContractTargetEditForm({
  formId,
  target,
  onSaved,
  onSubmittingChange,
}: {
  formId: string;
  target: ContractTarget;
  onSaved: (target: ContractTarget) => void | Promise<void>;
  onSubmittingChange: (submitting: boolean) => void;
}) {
  const [values, setValues] = useState(() => contractTargetFormValues(target));
  const [status, setStatus] = useState<ContractTargetStatus>(target.status);
  const [errors, setErrors] = useState<ContractTargetFormErrors>({});
  const [checked, setChecked] = useState(false);
  const [serverError, setServerError] = useState('');

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const invalid = validateContractTargetForm(values);
    setChecked(true);
    setErrors(invalid);
    if (Object.keys(invalid).length > 0) {
      focusFirstError(formId, invalid);
      return;
    }
    setServerError('');
    onSubmittingChange(true);
    try {
      await onSaved(await AdminContractTargetService.update(target.id, toContractTargetUpdateInput(values, status)));
    } catch (e) {
      setServerError(errorText(e, '계약 대상을 저장하지 못했습니다.'));
    } finally {
      onSubmittingChange(false);
    }
  };

  return (
    <form id={formId} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <FormError message={serverError} />
      <ContractTargetFields
        formId={formId}
        values={values}
        errors={errors}
        onChange={(next) => {
          setValues(next);
          if (checked) setErrors(validateContractTargetForm(next));
        }}
      />
      <FormField
        label="상태"
        htmlFor={`${formId}-status`}
        required
        hint="사용 중지한 대상은 승인할 때 고를 수 없습니다. 이미 승인한 부킹은 그대로입니다."
      >
        <Select
          id={`${formId}-status`}
          value={status}
          onChange={(event) => setStatus(event.target.value as ContractTargetStatus)}
        >
          {CONTRACT_TARGET_STATUSES.map((value) => (
            <option key={value} value={value}>
              {CONTRACT_TARGET_STATUS_LABEL[value]}
            </option>
          ))}
        </Select>
      </FormField>
    </form>
  );
}
