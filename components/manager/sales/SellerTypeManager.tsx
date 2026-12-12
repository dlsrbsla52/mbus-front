'use client';

import useSWR from 'swr';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Search, Undo2 } from 'lucide-react';
import PageHeader from '@/components/common/PageHeader';
import DataTable, { type DataTableColumn } from '@/components/common/DataTable';
import EmptyState from '@/components/common/EmptyState';
import FormField, { Select, TextInput } from '@/components/common/FormField';
import {
  FormError,
  QueryError,
  SuccessMessage,
  VersionStatusBadge,
  errorText,
  formatDateTime,
  primaryButton,
  secondaryButton,
} from '@/components/manager/sales/shared';
import { AdminSellerTypeService } from '@/lib/api/admin/sales';
import { addDaysToLocalDate, kstToday } from '@/lib/api/date-serializer';
import { AdminMemberService, MEMBER_TYPE_LABEL, type MemberSearchItem } from '@/lib/api/member';
import {
  PERIOD_STATUS_LABEL,
  SELLER_TYPES,
  SELLER_TYPE_LABEL,
  lastSellerTypePeriod,
  periodStatus,
  salesEarliestEffectiveFrom,
  sellerTypeCancelBlock,
  sellerTypeCancelConfirm,
  sellerTypeCancelNotice,
  sellerTypeOn,
  sortVersionsDesc,
  type SellerTypePeriod,
} from '@/lib/api/sales-model';
import {
  REASON_MAX_LENGTH,
  sellerTypeFormSchema,
  toSellerTypePeriodInput,
  type SellerTypeFormValues,
} from '@/lib/sales/validation';

/** 관리자 회원을 골라 판매자 유형(급여형·인센티브형) 기간을 보고 새 기간을 등록한다. */
export default function SellerTypeManager() {
  const [selected, setSelected] = useState<MemberSearchItem | null>(null);

  return (
    <>
      <PageHeader
        title="판매자 유형"
        description="관리자 회원의 판매자 유형(급여형·인센티브형)을 기간으로 관리합니다. 권한(회원 유형)과 따로 두며, 새 기간을 등록하면 이전 기간의 종료일이 자동으로 채워집니다. 잘못 넣은 마지막 기간은 취소할 수 있습니다."
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <AdminMemberPicker selectedId={selected?.memberId ?? null} onSelect={setSelected} />
        {selected ? (
          <SellerTypePanel key={selected.memberId} member={selected} />
        ) : (
          <EmptyState title="관리자 회원을 고르세요." description="왼쪽에서 아이디나 이름으로 찾은 뒤 선택합니다." />
        )}
      </div>
    </>
  );
}

function AdminMemberPicker({
  selectedId,
  onSelect,
}: {
  selectedId: string | null;
  onSelect: (member: MemberSearchItem) => void;
}) {
  const [keyword, setKeyword] = useState('');
  const [query, setQuery] = useState<string | null>(null);
  const { data, error, isLoading, mutate } = useSWR(
    query == null ? null : (['admin-seller-members', query] as const),
    ([, q]) => AdminMemberService.searchAdmins({ keyword: q || undefined, status: 'ACTIVE', size: 20 }),
  );

  const columns: DataTableColumn<MemberSearchItem>[] = [
    {
      key: 'name',
      header: '관리자',
      cell: (member) => (
        <div>
          <p className="font-semibold text-brand-black">{member.memberName || member.loginId}</p>
          <p className="text-xs text-brand-gray-500">{member.loginId}</p>
        </div>
      ),
    },
    {
      key: 'type',
      header: '회원 유형',
      width: '110px',
      cell: (member) => <span className="text-xs">{MEMBER_TYPE_LABEL[member.memberType] ?? member.memberType}</span>,
    },
    {
      key: 'select',
      header: '',
      width: '70px',
      align: 'right',
      cell: (member) =>
        member.memberId === selectedId ? (
          <span className="text-xs font-semibold text-brand-blue">선택됨</span>
        ) : (
          <button
            type="button"
            onClick={() => onSelect(member)}
            className="rounded-md border border-brand-gray-200 px-2 py-1 text-xs font-semibold text-brand-gray-700 hover:bg-brand-gray-50"
          >
            선택
          </button>
        ),
    },
  ];

  return (
    <section className="flex flex-col gap-3" aria-label="관리자 회원 찾기">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const next = keyword.trim();
          if (next === query) void mutate();
          else setQuery(next);
        }}
        className="flex items-center gap-2"
      >
        <label htmlFor="seller-member-keyword" className="sr-only">
          관리자 검색어
        </label>
        <input
          id="seller-member-keyword"
          type="search"
          value={keyword}
          maxLength={100}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder="아이디·이름·이메일 (비우면 전체)"
          className="min-w-0 flex-1 rounded-md border border-brand-gray-200 bg-white px-3 py-2 text-sm focus:border-brand-blue focus:outline-none focus:ring-1 focus:ring-brand-blue"
        />
        <button type="submit" className={`inline-flex shrink-0 items-center gap-1 ${secondaryButton}`}>
          <Search className="h-4 w-4" />
          검색
        </button>
      </form>
      <p className="text-xs text-brand-gray-500">활성 상태의 관리자 회원만 판매자 유형을 가질 수 있습니다.</p>

      {query == null ? null : error && !data ? (
        <QueryError error={error} fallback="관리자 회원을 찾지 못했습니다." onRetry={() => void mutate()} />
      ) : (
        <DataTable
          columns={columns}
          rows={data?.content ?? []}
          rowKey={(member) => member.memberId}
          loading={isLoading}
          empty={<EmptyState title="검색 결과가 없습니다." description="다른 검색어로 찾아보세요." />}
        />
      )}
      {data && data.totalElements > data.content.length && (
        <p className="text-xs text-brand-gray-500">
          {data.totalElements.toLocaleString()}명 중 {data.content.length}명을 보여 줍니다. 검색어를 좁혀 주세요.
        </p>
      )}
    </section>
  );
}

function SellerTypePanel({ member }: { member: MemberSearchItem }) {
  const { data, error, isLoading, mutate } = useSWR(['admin-seller-type', member.memberId] as const, ([, id]) =>
    AdminSellerTypeService.list(id),
  );
  const today = kstToday();
  // 새 기간의 시작일과 취소할 수 있는 기간의 시작일 하한(이번 달 1일). 백엔드 A0040·A0046 과 같은 기준이다.
  const earliest = salesEarliestEffectiveFrom(today);
  const periods = useMemo(() => sortVersionsDesc(data ?? []), [data]);
  const last = lastSellerTypePeriod(periods);
  const current = sellerTypeOn(periods, today);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const onCancel = async (period: SellerTypePeriod) => {
    if (!confirm(sellerTypeCancelConfirm(period))) return;
    setCancellingId(period.id);
    setActionError('');
    setNotice('');
    try {
      const result = await AdminSellerTypeService.cancel(member.memberId, period.id);
      setNotice(sellerTypeCancelNotice(result));
      await mutate();
    } catch (e) {
      setActionError(errorText(e, '판매자 유형 기간을 취소하지 못했습니다.'));
      // 다른 관리자가 기간을 더 넣었으면(A0045) 목록이 달라졌으므로 다시 불러온다.
      void mutate();
    } finally {
      setCancellingId(null);
    }
  };

  const columns: DataTableColumn<SellerTypePeriod>[] = [
    {
      key: 'type',
      header: '유형',
      width: '110px',
      cell: (period) => <span className="font-semibold">{SELLER_TYPE_LABEL[period.sellerType] ?? period.sellerType}</span>,
    },
    {
      key: 'period',
      header: '기간',
      cell: (period) => (
        <div className="flex flex-col items-start gap-1">
          <span className="whitespace-nowrap font-mono text-xs">
            {period.effectiveFrom} ~ {period.effectiveTo ?? ''}
          </span>
          <VersionStatusBadge status={periodStatus(period, today)} labels={PERIOD_STATUS_LABEL} />
        </div>
      ),
    },
    {
      key: 'reason',
      header: '사유',
      cell: (period) => <span className="text-xs text-brand-gray-700">{period.reason || '—'}</span>,
    },
    {
      key: 'createdAt',
      header: '등록',
      width: '150px',
      cell: (period) => <span className="text-xs text-brand-gray-500">{formatDateTime(period.createdAt)}</span>,
    },
    {
      key: 'cancel',
      header: '',
      width: '90px',
      align: 'right',
      cell: (period) => {
        // 취소 칸은 마지막 기간 행에만 둔다. 하한 전에 시작한 마지막 기간은 까닭을 보여 준다.
        if (period.id !== last?.id) return null;
        const block = sellerTypeCancelBlock(periods, period, earliest);
        if (block) {
          return (
            <span className="text-xs text-brand-gray-500" title={block}>
              취소 불가
            </span>
          );
        }
        return (
          <button
            type="button"
            onClick={() => void onCancel(period)}
            disabled={cancellingId != null}
            aria-label={`${period.effectiveFrom}부터의 기간 취소`}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-danger hover:bg-danger-soft disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" />
            {cancellingId === period.id ? '취소 중…' : '취소'}
          </button>
        );
      },
    },
  ];

  return (
    <section className="flex flex-col gap-4" aria-label="판매자 유형 기간">
      <div className="rounded-lg border border-brand-gray-200 bg-white p-4">
        <p className="text-base font-bold text-brand-black">
          {member.memberName || member.loginId}
          <span className="ml-2 text-xs font-normal text-brand-gray-500">{member.loginId}</span>
        </p>
        <p className="mt-1 text-sm text-brand-gray-600">
          오늘 판매자 유형:{' '}
          {data ? (
            <span className="font-semibold text-brand-black">
              {current ? SELLER_TYPE_LABEL[current.sellerType] : '지정 안 됨'}
            </span>
          ) : (
            '—'
          )}
        </p>
      </div>

      <SuccessMessage message={notice} />
      <FormError message={actionError} />
      {error && !data ? (
        <QueryError error={error} fallback="판매자 유형 기간을 불러오지 못했습니다." onRetry={() => void mutate()} />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={periods}
            rowKey={(period) => period.id}
            loading={isLoading}
            empty={<EmptyState title="등록된 기간이 없습니다." description="아래에서 첫 기간을 등록하세요." />}
          />
          {last && (
            <p className="text-xs text-brand-gray-500">
              마지막 기간만, 시작일이 {earliest}(이번 달 1일) 이후일 때 취소할 수 있습니다. 취소하면 그 기간을 넣을 때
              자동으로 끝난 이전 기간이 다시 이어집니다.
            </p>
          )}
        </>
      )}

      {data && (
        <SellerTypeForm
          memberId={member.memberId}
          earliest={earliest}
          latest={last}
          onCreated={async (message) => {
            setActionError('');
            setNotice(message);
            await mutate();
          }}
        />
      )}
    </section>
  );
}

function SellerTypeForm({
  memberId,
  earliest,
  latest,
  onCreated,
}: {
  memberId: string;
  /** 시작일 하한(이번 달 1일, KST). */
  earliest: string;
  latest: SellerTypePeriod | null;
  onCreated: (message: string) => void | Promise<void>;
}) {
  const schema = useMemo(() => sellerTypeFormSchema(earliest, latest), [earliest, latest]);
  // 새 시작일은 마지막 기간의 종료일(끝난 기간) 또는 시작일(이어지는 기간)보다 뒤여야 한다.
  const after = latest ? (latest.effectiveTo ?? latest.effectiveFrom) : null;
  const minDate = after && after >= earliest ? addDaysToLocalDate(after, 1) : earliest;
  const [serverError, setServerError] = useState('');
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SellerTypeFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { effectiveFrom: '', reason: '' },
  });

  const onSubmit = async (values: SellerTypeFormValues) => {
    setServerError('');
    try {
      const input = toSellerTypePeriodInput(values);
      await AdminSellerTypeService.create(memberId, input);
      reset({ effectiveFrom: '', reason: '' });
      await onCreated(`${input.effectiveFrom}부터 ${SELLER_TYPE_LABEL[input.sellerType]}으로 등록했습니다.`);
    } catch (e) {
      setServerError(errorText(e, '판매자 유형을 등록하지 못했습니다.'));
    }
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="flex flex-col gap-4 rounded-lg border border-brand-gray-200 bg-white p-4"
    >
      <h3 className="text-sm font-bold text-brand-black">새 기간 등록</h3>
      <FormError message={serverError} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField label="판매자 유형" htmlFor="seller-type" required error={errors.sellerType?.message}>
          <Select id="seller-type" defaultValue="" {...register('sellerType')} invalid={!!errors.sellerType}>
            <option value="" disabled>
              선택하세요
            </option>
            {SELLER_TYPES.map((type) => (
              <option key={type} value={type}>
                {SELLER_TYPE_LABEL[type]}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField
          label="적용 시작일"
          htmlFor="seller-effective-from"
          required
          error={errors.effectiveFrom?.message}
          hint={
            after && after >= earliest
              ? `${after}보다 뒤의 날짜를 고르세요.`
              : `${earliest}(이번 달 1일)부터 고를 수 있습니다.`
          }
        >
          <TextInput
            id="seller-effective-from"
            type="date"
            min={minDate}
            max="9999-12-31"
            {...register('effectiveFrom')}
            invalid={!!errors.effectiveFrom}
          />
        </FormField>
      </div>
      <FormField label="변경 사유" htmlFor="seller-reason" error={errors.reason?.message}>
        <TextInput
          id="seller-reason"
          maxLength={REASON_MAX_LENGTH}
          autoComplete="off"
          {...register('reason')}
          invalid={!!errors.reason}
        />
      </FormField>
      <div className="flex justify-end">
        <button type="submit" disabled={isSubmitting} className={primaryButton}>
          {isSubmitting ? '등록 중…' : '기간 등록'}
        </button>
      </div>
    </form>
  );
}
