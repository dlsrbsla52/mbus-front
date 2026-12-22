'use client';

import { useId, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import DataTable, { type DataTableColumn } from '@/components/common/DataTable';
import Drawer from '@/components/common/Drawer';
import EmptyState from '@/components/common/EmptyState';
import FormField, { Select, TextInput } from '@/components/common/FormField';
import PageHeader from '@/components/common/PageHeader';
import { useGradePrices, useRevalidateGradePrices } from '@/hooks/manager/stop-grade/useStopGrade';
import { AdminStopGradeService } from '@/lib/api/admin/stop-grade';
import { formatKstDateTime, kstToday } from '@/lib/api/date-serializer';
import { SALES_GRADES } from '@/lib/api/grade-model';
import { GRADE_PRICE_STATE_LABEL, type GradePrice, type GradePriceState } from '@/lib/api/grade-price-model';
import type { SalesGrade } from '@/lib/api/partner-model';
import { formatFrom, formatWon } from '@/lib/api/sales-model';
import {
  canDeleteGradePrice,
  gradePriceFieldError,
  toGradePriceRequest,
  validateGradePriceForm,
  type GradePriceFormErrors,
  type GradePriceFormValues,
} from '@/lib/stop-grade/grade-price';
import { FormError, QueryState, SuccessMessage, errorText, primaryButton, rowActionButton, secondaryButton } from '../sales/shared';

const BADGE = 'inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold';
const STATE_BADGE: Record<GradePriceState, string> = {
  CURRENT: 'bg-success-soft text-success-strong',
  SCHEDULED: 'bg-brand-blue-soft text-brand-blue',
  SUPERSEDED: 'bg-brand-gray-100 text-brand-gray-600',
};

function GradePriceStateBadge({ state }: { state: GradePriceState }) {
  return (
    <span className={`${BADGE} ${STATE_BADGE[state] ?? STATE_BADGE.SUPERSEDED}`}>{GRADE_PRICE_STATE_LABEL[state] ?? state}</span>
  );
}

const gradeOrder = (grade: string) => {
  const index = (SALES_GRADES as readonly string[]).indexOf(grade);
  return index < 0 ? SALES_GRADES.length : index;
};

/** 이력 순서: 등급 순, 같은 등급은 적용 시작일이 늦은 것부터. */
const sortPrices = (prices: readonly GradePrice[]): GradePrice[] =>
  [...prices].sort((a, b) => gradeOrder(a.grade) - gradeOrder(b.grade) || b.effectiveFrom.localeCompare(a.effectiveFrom));

const priceText = (price: Pick<GradePrice, 'effectiveFrom' | 'monthlyPrice'>) =>
  `${formatFrom(price.effectiveFrom)} ${formatWon(price.monthlyPrice)}`;

/**
 * 등급별 월 단가. 등급마다 지금 적용 중인 단가와 앞으로 적용될 단가를 보이고, 아래에 모든 이력을 둔다.
 * 고치지 않고 적용 시작일과 함께 새 단가를 쌓는다. 적용 시작일이 오늘이거나 앞날인 단가만 지울 수 있다(잘못 넣은 것을 그날 고친다).
 * 확정할 때 정류장 예외 단가가 없으면 확정한 날 적용 중인 단가를 쓰고, 확정한 값은 따로 남아 바꾸거나 지워도 그대로다.
 */
export default function GradePriceManager() {
  const { data, error, isLoading, mutate } = useGradePrices();
  const revalidate = useRevalidateGradePrices();
  const [today] = useState(() => kstToday());
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<GradePrice | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [notice, setNotice] = useState('');
  const prices = data ? sortPrices(data) : [];

  const createButton = (
    <button
      type="button"
      onClick={() => {
        setNotice('');
        setCreating(true);
      }}
      className={`inline-flex items-center gap-1 ${primaryButton}`}
    >
      <Plus className="h-4 w-4" aria-hidden="true" />
      단가 등록
    </button>
  );

  const remove = async (price: GradePrice) => {
    setDeleteBusy(true);
    setDeleteError('');
    try {
      await AdminStopGradeService.deleteGradePrice(price.id);
      setDeleting(null);
      setNotice(`등급별 단가를 지웠습니다: ${price.grade} ${priceText(price)}`);
    } catch (e) {
      setDeleteError(errorText(e, '단가를 지우지 못했습니다.'));
    } finally {
      setDeleteBusy(false);
      void revalidate();
    }
  };

  const columns: DataTableColumn<GradePrice>[] = [
    {
      key: 'grade',
      header: <span className="whitespace-nowrap">등급</span>,
      cell: (price) => <span className="font-semibold text-brand-black">{price.grade}</span>,
    },
    {
      key: 'effectiveFrom',
      header: <span className="whitespace-nowrap">적용 시작일</span>,
      cell: (price) => <span className="whitespace-nowrap tabular-nums">{price.effectiveFrom}</span>,
    },
    {
      key: 'monthlyPrice',
      header: <span className="whitespace-nowrap">월 단가</span>,
      align: 'right',
      cell: (price) => <span className="whitespace-nowrap tabular-nums">{formatWon(price.monthlyPrice)}</span>,
    },
    { key: 'state', header: '상태', cell: (price) => <GradePriceStateBadge state={price.state} /> },
    {
      key: 'createdAt',
      header: <span className="whitespace-nowrap">등록일시</span>,
      cell: (price) => <span className="whitespace-nowrap text-xs tabular-nums text-brand-gray-600">{formatKstDateTime(price.createdAt)}</span>,
    },
    {
      key: 'actions',
      header: '동작',
      width: '1%',
      align: 'right',
      cell: (price) =>
        canDeleteGradePrice(price, today) ? (
          <button
            type="button"
            onClick={() => {
              setNotice('');
              setDeleteError('');
              setDeleting(price);
            }}
            aria-label={`${price.grade} ${priceText(price)} 지우기`}
            className={`${rowActionButton} text-danger hover:bg-danger-soft`}
          >
            지우기
          </button>
        ) : (
          <span className="whitespace-nowrap text-xs text-brand-gray-400">적용 시작함</span>
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title="등급별 단가"
        description="등급마다 월 단가를 적용 시작일과 함께 등록합니다. 확정할 때 정류장 예외 단가가 없으면 확정한 날 적용 중인 등급별 단가를 씁니다."
        actions={createButton}
      />

      <div className="flex flex-col gap-6">
        <SuccessMessage message={notice} />
        <QueryState error={error} hasData={data != null} fallback="등급별 단가를 불러오지 못했습니다." onRetry={() => void mutate()}>
          <GradeSummary prices={prices} loading={!data && isLoading} />
          <section aria-labelledby="grade-price-history" className="flex flex-col gap-3">
            <div>
              <h2 id="grade-price-history" className="text-base font-bold text-brand-black">
                이력
              </h2>
              <p className="text-xs text-brand-gray-600">
                단가는 고치지 않고 새로 등록합니다. 적용 시작일이 오늘이거나 앞날인 단가만 지울 수 있습니다. 확정한 부킹의 단가는 따로 남아 바뀌지 않습니다.
              </p>
            </div>
            <DataTable
              columns={columns}
              rows={prices}
              rowKey={(price) => price.id}
              loading={!data && isLoading}
              empty={<EmptyState title="등록된 등급별 단가가 없습니다." description="단가를 등록하세요." action={createButton} />}
            />
          </section>
        </QueryState>
      </div>

      {creating && (
        <GradePriceCreateDrawer
          today={today}
          onClose={() => setCreating(false)}
          onCreated={async (price) => {
            setCreating(false);
            setNotice(`등급별 단가를 등록했습니다: ${price.grade} ${priceText(price)}`);
            await revalidate();
          }}
        />
      )}
      <ConfirmDialog
        open={deleting != null}
        tone="danger"
        title="등급별 단가 지우기"
        message={
          deleting && (
            <span className="flex flex-col gap-2">
              <span>
                {deleting.grade} 등급의 {priceText(deleting)} 단가를 지웁니다. 이미 확정한 부킹의 단가는 바뀌지 않습니다.
              </span>
              {deleteError && (
                <span role="alert" className="text-danger">
                  {deleteError}
                </span>
              )}
            </span>
          )
        }
        confirmLabel="지우기"
        busyLabel="지우는 중…"
        busy={deleteBusy}
        onConfirm={() => deleting && void remove(deleting)}
        onCancel={() => setDeleting(null)}
      />
    </>
  );
}

/** 등급마다 지금 적용 중인 단가와 앞으로 적용될 단가. */
function GradeSummary({ prices, loading }: { prices: GradePrice[]; loading: boolean }) {
  return (
    <section aria-labelledby="grade-price-summary" className="flex flex-col gap-3">
      <h2 id="grade-price-summary" className="text-base font-bold text-brand-black">
        등급마다 지금과 앞으로
      </h2>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {SALES_GRADES.map((grade) => {
          const ofGrade = prices.filter((price) => price.grade === grade);
          const current = ofGrade.find((price) => price.state === 'CURRENT');
          const scheduled = ofGrade.filter((price) => price.state === 'SCHEDULED').reverse();
          return (
            <li key={grade} className="flex flex-col gap-2 rounded-lg border border-brand-gray-200 bg-white px-4 py-3">
              <p className="text-sm font-bold text-brand-black">{grade}</p>
              <div>
                <p className="text-xs text-brand-gray-500">적용 중</p>
                {loading ? (
                  <p className="text-sm text-brand-gray-400">불러오는 중…</p>
                ) : current ? (
                  <p className="text-sm text-brand-black">
                    <span className="text-lg font-bold tabular-nums">{formatWon(current.monthlyPrice)}</span>
                    <span className="ml-1 text-xs tabular-nums text-brand-gray-500">{formatFrom(current.effectiveFrom)}</span>
                  </p>
                ) : (
                  <p className="text-sm font-semibold text-warning-strong">없음</p>
                )}
              </div>
              <div>
                <p className="text-xs text-brand-gray-500">적용 예정</p>
                {scheduled.length === 0 ? (
                  <p className="text-sm text-brand-gray-500">—</p>
                ) : (
                  <ul className="flex flex-col gap-0.5">
                    {scheduled.map((price) => (
                      <li key={price.id} className="whitespace-nowrap text-sm tabular-nums text-brand-black">
                        {priceText(price)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** 등급별 단가 등록. 같은 등급과 적용 시작일이 있으면 시작일 칸에 서버 문구를 단다. */
function GradePriceCreateDrawer({
  today,
  onClose,
  onCreated,
}: {
  today: string;
  onClose: () => void;
  onCreated: (price: GradePrice) => Promise<void>;
}) {
  const formId = useId();
  const [values, setValues] = useState<GradePriceFormValues>({ grade: '', effectiveFrom: today, monthlyPrice: '' });
  const [errors, setErrors] = useState<GradePriceFormErrors>({});
  const [validated, setValidated] = useState(false);
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  const change = (next: GradePriceFormValues) => {
    setValues(next);
    if (validated) setErrors(validateGradePriceForm(next, kstToday()));
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const invalid = validateGradePriceForm(values, kstToday());
    setValidated(true);
    setErrors(invalid);
    const first = (['grade', 'effectiveFrom', 'monthlyPrice'] as const).find((field) => invalid[field]);
    if (first) {
      document.getElementById(`${formId}-${first}`)?.focus();
      return;
    }
    setServerError('');
    setSaving(true);
    try {
      const price = await AdminStopGradeService.createGradePrice(toGradePriceRequest(values));
      await onCreated(price);
    } catch (e) {
      const field = gradePriceFieldError(e);
      if (field) {
        setErrors((current) => ({ ...current, [field.field]: field.message }));
        document.getElementById(`${formId}-${field.field}`)?.focus();
      } else {
        setServerError(errorText(e, '단가를 등록하지 못했습니다.'));
      }
      setSaving(false);
    }
  };

  return (
    <Drawer
      open
      size="md"
      onClose={onClose}
      busy={saving}
      title="등급별 단가 등록"
      description="적용 시작일부터 이 단가를 씁니다. 같은 등급에 앞서 등록한 단가는 이날부터 지난 단가가 됩니다."
      footer={
        <>
          <button type="button" onClick={onClose} disabled={saving} className={secondaryButton}>
            취소
          </button>
          <button type="submit" form={formId} disabled={saving} className={primaryButton}>
            {saving ? '등록 중…' : '등록'}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        <FormError message={serverError} />
        <FormField label="등급" htmlFor={`${formId}-grade`} required error={errors.grade}>
          <Select
            id={`${formId}-grade`}
            value={values.grade}
            onChange={(event) => change({ ...values, grade: event.target.value as SalesGrade | '' })}
          >
            <option value="">고르세요</option>
            {SALES_GRADES.map((grade) => (
              <option key={grade} value={grade}>
                {grade}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField
          label="적용 시작일"
          htmlFor={`${formId}-effectiveFrom`}
          required
          error={errors.effectiveFrom}
          hint="오늘부터 고를 수 있습니다."
        >
          <TextInput
            id={`${formId}-effectiveFrom`}
            type="date"
            value={values.effectiveFrom}
            min={today}
            max="9999-12-31"
            className="tabular-nums"
            onChange={(event) => change({ ...values, effectiveFrom: event.target.value })}
          />
        </FormField>
        <FormField
          label="월 단가"
          htmlFor={`${formId}-monthlyPrice`}
          required
          error={errors.monthlyPrice}
          hint="0보다 큰 원 단위 숫자만 넣습니다(쉼표 없이)."
        >
          <div className="flex items-center gap-2">
            <TextInput
              id={`${formId}-monthlyPrice`}
              inputMode="numeric"
              value={values.monthlyPrice}
              className="text-right tabular-nums"
              onChange={(event) => change({ ...values, monthlyPrice: event.target.value })}
            />
            <span className="shrink-0 text-sm text-brand-gray-600">원</span>
          </div>
        </FormField>
      </form>
    </Drawer>
  );
}
