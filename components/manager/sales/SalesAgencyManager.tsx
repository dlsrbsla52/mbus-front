'use client';

import useSWR from 'swr';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Pencil, Plus } from 'lucide-react';
import PageHeader from '@/components/common/PageHeader';
import DataTable, { type DataTableColumn } from '@/components/common/DataTable';
import EmptyState from '@/components/common/EmptyState';
import Modal from '@/components/common/Modal';
import FormField, { Select, TextInput } from '@/components/common/FormField';
import {
  AgencyStatusBadge,
  FormError,
  QueryError,
  SALES_AGENCIES_KEY,
  SuccessMessage,
  errorText,
  formatDateTime,
  primaryButton,
  secondaryButton,
} from '@/components/manager/sales/shared';
import { AdminSalesAgencyService } from '@/lib/api/admin/sales';
import {
  SALES_AGENCY_STATUSES,
  SALES_AGENCY_STATUS_LABEL,
  type SalesAgency,
} from '@/lib/api/sales-model';
import {
  AGENCY_NAME_MAX_LENGTH,
  salesAgencyCreateSchema,
  salesAgencyUpdateSchema,
  type SalesAgencyCreateFormValues,
  type SalesAgencyUpdateFormValues,
} from '@/lib/sales/validation';

/** 대행사(파트너사) 목록·등록·수정. 대행사는 로그인 계정이 없는 조직 데이터다. */
export default function SalesAgencyManager() {
  const { data, error, isLoading, mutate } = useSWR(SALES_AGENCIES_KEY, () => AdminSalesAgencyService.list());
  const agencies = useMemo(
    () =>
      [...(data ?? [])].sort((a, b) =>
        a.status === b.status ? a.name.localeCompare(b.name, 'ko') : a.status === 'ACTIVE' ? -1 : 1,
      ),
    [data],
  );
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<SalesAgency | null>(null);
  const [notice, setNotice] = useState('');

  const columns: DataTableColumn<SalesAgency>[] = [
    { key: 'name', header: '대행사 이름', cell: (agency) => <span className="font-semibold">{agency.name}</span> },
    { key: 'status', header: '상태', width: '110px', cell: (agency) => <AgencyStatusBadge status={agency.status} /> },
    {
      key: 'createdAt',
      header: '등록일시',
      width: '180px',
      cell: (agency) => <span className="text-xs text-brand-gray-600">{formatDateTime(agency.createdAt)}</span>,
    },
    {
      key: 'updatedAt',
      header: '수정일시',
      width: '180px',
      cell: (agency) => <span className="text-xs text-brand-gray-600">{formatDateTime(agency.updatedAt)}</span>,
    },
    {
      key: 'actions',
      header: '',
      width: '80px',
      align: 'right',
      cell: (agency) => (
        <button
          type="button"
          onClick={() => {
            setNotice('');
            setEditing(agency);
          }}
          aria-label={`${agency.name} 수정`}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-brand-gray-700 hover:bg-brand-gray-100"
        >
          <Pencil className="h-3.5 w-3.5" />
          수정
        </button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="대행사"
        description="계약을 대신 판매하는 파트너사를 등록합니다. 계약의 판매 채널과 대행사 수수료 요율에서 이 목록을 씁니다."
        actions={
          <button
            type="button"
            onClick={() => {
              setNotice('');
              setCreating(true);
            }}
            className={`inline-flex items-center gap-1.5 ${primaryButton}`}
          >
            <Plus className="h-4 w-4" />
            대행사 등록
          </button>
        }
      />

      <div className="flex flex-col gap-4">
        <SuccessMessage message={notice} />
        {error && !data ? (
          <QueryError error={error} fallback="대행사 목록을 불러오지 못했습니다." onRetry={() => void mutate()} />
        ) : (
          <DataTable
            columns={columns}
            rows={agencies}
            rowKey={(agency) => agency.id}
            loading={isLoading}
            empty={<EmptyState title="등록된 대행사가 없습니다." description="대행사 등록으로 시작하세요." />}
          />
        )}
      </div>

      {creating && (
        <Modal open onClose={() => setCreating(false)} title="대행사 등록">
          <AgencyCreateForm
            onCancel={() => setCreating(false)}
            onSaved={async (name) => {
              setCreating(false);
              setNotice(`대행사 "${name}"을(를) 등록했습니다.`);
              await mutate();
            }}
          />
        </Modal>
      )}

      {editing && (
        <Modal open onClose={() => setEditing(null)} title="대행사 수정">
          <AgencyUpdateForm
            agency={editing}
            onCancel={() => setEditing(null)}
            onSaved={async (name) => {
              setEditing(null);
              setNotice(`대행사 "${name}"을(를) 수정했습니다.`);
              await mutate();
            }}
          />
        </Modal>
      )}
    </>
  );
}

function AgencyCreateForm({ onCancel, onSaved }: { onCancel: () => void; onSaved: (name: string) => void | Promise<void> }) {
  const [serverError, setServerError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SalesAgencyCreateFormValues>({
    resolver: zodResolver(salesAgencyCreateSchema),
    defaultValues: { name: '' },
  });

  const onSubmit = async (values: SalesAgencyCreateFormValues) => {
    setServerError('');
    try {
      await AdminSalesAgencyService.create(values);
      await onSaved(values.name.trim());
    } catch (e) {
      setServerError(errorText(e, '대행사를 등록하지 못했습니다.'));
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      <FormError message={serverError} />
      <FormField label="대행사 이름" htmlFor="agency-name" required error={errors.name?.message}>
        <TextInput
          id="agency-name"
          maxLength={AGENCY_NAME_MAX_LENGTH}
          autoComplete="off"
          {...register('name')}
          invalid={!!errors.name}
        />
      </FormField>
      <FormActions onCancel={onCancel} submitting={isSubmitting} submitLabel="등록" />
    </form>
  );
}

function AgencyUpdateForm({
  agency,
  onCancel,
  onSaved,
}: {
  agency: SalesAgency;
  onCancel: () => void;
  onSaved: (name: string) => void | Promise<void>;
}) {
  const [serverError, setServerError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<SalesAgencyUpdateFormValues>({
    resolver: zodResolver(salesAgencyUpdateSchema),
    defaultValues: { name: agency.name, status: agency.status },
  });

  const onSubmit = async (values: SalesAgencyUpdateFormValues) => {
    setServerError('');
    try {
      await AdminSalesAgencyService.update(agency.id, values);
      await onSaved(values.name.trim());
    } catch (e) {
      setServerError(errorText(e, '대행사를 수정하지 못했습니다.'));
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      <FormError message={serverError} />
      <FormField label="대행사 이름" htmlFor="agency-edit-name" required error={errors.name?.message}>
        <TextInput
          id="agency-edit-name"
          maxLength={AGENCY_NAME_MAX_LENGTH}
          autoComplete="off"
          {...register('name')}
          invalid={!!errors.name}
        />
      </FormField>
      <FormField
        label="상태"
        htmlFor="agency-edit-status"
        required
        error={errors.status?.message}
        hint="거래를 멈춘 대행사는 새 계약의 판매 채널로 고르지 않습니다. 기존 계약과 요율 이력은 남습니다."
      >
        <Select id="agency-edit-status" {...register('status')} invalid={!!errors.status}>
          {SALES_AGENCY_STATUSES.map((status) => (
            <option key={status} value={status}>
              {SALES_AGENCY_STATUS_LABEL[status]}
            </option>
          ))}
        </Select>
      </FormField>
      <FormActions onCancel={onCancel} submitting={isSubmitting} submitLabel="저장" disabled={!isDirty} />
    </form>
  );
}

function FormActions({
  onCancel,
  submitting,
  submitLabel,
  disabled,
}: {
  onCancel: () => void;
  submitting: boolean;
  submitLabel: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-end gap-2 pt-2">
      <button type="button" onClick={onCancel} disabled={submitting} className={secondaryButton}>
        취소
      </button>
      <button type="submit" disabled={submitting || disabled} className={primaryButton}>
        {submitting ? '저장 중…' : submitLabel}
      </button>
    </div>
  );
}
