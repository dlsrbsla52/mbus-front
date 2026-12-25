'use client';

import useSWR from 'swr';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, X } from 'lucide-react';
import DataTable, { type DataTableColumn } from '@/components/common/DataTable';
import Pagination from '@/components/common/Pagination';
import { StopService } from '@/lib/api/stop';
import type { Stop } from '@/lib/api/stop-model';
import StopNumber from '@/components/common/StopNumber';
import {
  ReservationService,
  type ReservationCreateResponse,
} from '@/lib/api/reservation';
import { kstToday, toApiOffsetDateTime, toApiLocalDate } from '@/lib/api/date-serializer';
import { extractApiError } from '@/lib/api/result-codes';
import { desiredStartDateError } from '@/lib/reservation/start-date';

const STEPS = [
  { id: 1, label: '정류장 선택' },
  { id: 2, label: '상담 일정 입력' },
  { id: 3, label: '예약 확인' },
] as const;

interface Draft {
  stops: Stop[];
  consultationDate?: string;
  desiredContractStartDate?: string;
}

export default function ReservationNewPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [draft, setDraft] = useState<Draft>({ stops: [] });

  const [keyword, setKeyword] = useState('');
  const [submittedKeyword, setSubmittedKeyword] = useState('');
  const [stopPage, setStopPage] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [startDateError, setStartDateError] = useState<string | null>(null);
  // 일부 정류장만 예약된 경우의 정류장별 결과. 전부 성공하면 바로 목록으로 이동하므로 쓰지 않는다.
  const [result, setResult] = useState<ReservationCreateResponse | null>(null);

  const { data: stops, isLoading: stopsLoading, error: stopQueryError } = useSWR(
    step === 1 ? ['reservation-stop-options', stopPage, submittedKeyword] as const : null,
    ([, page, keyword]) => StopService.list({ page, size: 10, bookableOnly: true, ...(keyword ? { keyword } : {}) }),
  );
  const stopsError = stopQueryError && extractApiError(stopQueryError, '정류장 목록을 불러오지 못했습니다.');

  const toggleStop = (s: Stop) => {
    const already = draft.stops.some((x) => x.id === s.id);
    setDraft({
      ...draft,
      stops: already ? draft.stops.filter((x) => x.id !== s.id) : [...draft.stops, s],
    });
  };

  const checkStartDate = (): boolean => {
    const message = desiredStartDateError(draft.desiredContractStartDate, kstToday());
    setStartDateError(message);
    return message === null;
  };

  const onSubmitReservation = async () => {
    if (!draft.stops.length || !draft.consultationDate || !draft.desiredContractStartDate) return;
    // 확인 화면을 연 채 자정을 넘겼으면 고른 날짜가 지났을 수 있다. 날짜 칸으로 돌려보낸다.
    if (!checkStartDate()) {
      setSubmitError('');
      setStep(2);
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    try {
      const res = await ReservationService.create({
        stopId: draft.stops.map((s) => s.id),
        consultationRequestedAt: toApiOffsetDateTime(draft.consultationDate),
        desiredContractStartDate: toApiLocalDate(draft.desiredContractStartDate),
      });
      // 정류장별로 따로 처리되어 일부만 성공할 수 있다. 실패가 있으면 HTTP 200 이어도 결과를 보여준다.
      if (res.failureCount === 0) {
        router.replace('/reservation');
        return;
      }
      setResult(res);
    } catch (e) {
      setSubmitError(extractApiError(e, '예약하지 못했습니다.'));
    } finally {
      setSubmitting(false);
    }
  };

  // 실패한 정류장만 남기고 1단계로 돌아가 다른 정류장을 고르게 한다.
  const onReselectFailed = () => {
    if (!result) return;
    const failedIds = new Set(result.results.filter((r) => !r.success).map((r) => r.stopId));
    setDraft({ ...draft, stops: draft.stops.filter((s) => failedIds.has(s.id)) });
    setResult(null);
    setStep(1);
  };

  const stopNameOf = (stopId: string) =>
    draft.stops.find((s) => s.id === stopId)?.name ?? stopId;

  const stopColumns: DataTableColumn<Stop>[] = [
    {
      key: 'check',
      header: '',
      width: '40px',
      cell: (s) => (
        <input
          type="checkbox"
          checked={draft.stops.some((x) => x.id === s.id)}
          onChange={() => toggleStop(s)}
          className="h-4 w-4 accent-brand-blue"
        />
      ),
    },
    {
      key: 'stopNumber',
      header: '정류장 번호',
      width: '110px',
      cell: (s) => <StopNumber stop={s} />,
    },
    {
      key: 'name',
      header: '정류장명',
      cell: (s) => (
        <button
          type="button"
          onClick={() => toggleStop(s)}
          className="text-left font-semibold hover:text-brand-blue"
        >
          {s.name}
        </button>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-4xl px-6 py-12">
      <h1 className="text-2xl font-black text-brand-black tracking-tight">예약하기</h1>
      <p className="mt-1 text-sm text-brand-gray-500">
        정류장을 선택하고 상담 희망일을 입력하면 상담 예약이 접수됩니다.
      </p>

      <ol className="mt-6 flex items-center gap-2 text-xs">
        {STEPS.map((s, idx) => (
          <li key={s.id} className="flex items-center gap-2">
            <span
              className={
                step >= s.id
                  ? 'flex h-6 w-6 items-center justify-center rounded-full bg-brand-black text-[10px] font-bold text-white'
                  : 'flex h-6 w-6 items-center justify-center rounded-full bg-brand-gray-200 text-[10px] font-bold text-brand-gray-500'
              }
            >
              {s.id}
            </span>
            <span className={step >= s.id ? 'font-bold text-brand-black' : 'text-brand-gray-500'}>
              {s.label}
            </span>
            {idx < STEPS.length - 1 && <span className="text-brand-gray-300">›</span>}
          </li>
        ))}
      </ol>

      <section className="mt-8 rounded-lg border border-brand-gray-200 bg-white p-6">
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-brand-black">1. 정류장 선택</h2>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setStopPage(0);
                setSubmittedKeyword(keyword.trim());
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="정류장 이름·번호로 검색"
                className="w-full max-w-sm rounded-md border border-brand-gray-200 bg-white px-3 py-2 text-sm focus:border-brand-blue focus:outline-none focus:ring-1 focus:ring-brand-blue"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-md border border-brand-gray-300 px-3 py-2 text-sm font-semibold text-brand-gray-700 hover:bg-brand-gray-50"
              >
                <Search className="h-4 w-4" />
                검색
              </button>
            </form>

            {stopsError && (
              <div className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
                {stopsError}
              </div>
            )}

            <DataTable
              columns={stopColumns}
              rows={stops?.content ?? []}
              rowKey={(s) => s.id}
              loading={stopsLoading}
            />

            {stops && (
              <div className="flex items-center justify-between text-xs text-brand-gray-500">
                <span>전체 {stops.totalElements.toLocaleString()}건</span>
                <Pagination
                  page={stops.page}
                  totalPages={stops.totalPages}
                  onChange={setStopPage}
                />
              </div>
            )}

            {draft.stops.length > 0 && (
              <div className="space-y-2 rounded-md border border-brand-blue/30 bg-brand-blue/5 p-3">
                <p className="text-xs font-semibold text-brand-blue">
                  선택된 정류장 {draft.stops.length}개
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {draft.stops.map((s) => (
                    <span
                      key={s.id}
                      className="inline-flex items-center gap-1 rounded-full bg-white border border-brand-gray-200 px-2.5 py-1 text-xs font-semibold text-brand-black"
                    >
                      {s.name}
                      <button
                        type="button"
                        onClick={() => toggleStop(s)}
                        className="text-brand-gray-400 hover:text-danger"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                disabled={draft.stops.length === 0}
                onClick={() => setStep(2)}
                className="rounded-md bg-brand-black px-4 py-2 text-sm font-semibold text-white hover:bg-brand-gray-800 disabled:opacity-40"
              >
                다음 — 상담 일정
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-brand-black">2. 상담 일정 입력</h2>

            <div className="rounded-md bg-brand-gray-50 px-4 py-3 text-sm">
              <p className="text-xs text-brand-gray-500">선택한 정류장 {draft.stops.length}개</p>
              <p className="mt-1 text-xs text-brand-gray-700">
                {draft.stops.map((s) => s.name).join(' · ')}
              </p>
            </div>

            <div className="space-y-3">
              <label className="block text-sm">
                <span className="block text-xs font-semibold text-brand-gray-600">
                  상담 희망일 <span className="text-danger">*</span>
                </span>
                <input
                  type="date"
                  value={draft.consultationDate ?? ''}
                  onChange={(e) => setDraft({ ...draft, consultationDate: e.target.value })}
                  className="mt-1 rounded-md border border-brand-gray-300 px-3 py-2 text-sm focus:border-brand-blue focus:outline-none focus:ring-1 focus:ring-brand-blue"
                />
              </label>

              <label className="block text-sm">
                <span className="block text-xs font-semibold text-brand-gray-600">
                  계약 시작 희망일 <span className="text-danger">*</span>
                </span>
                <input
                  type="date"
                  min={kstToday()}
                  value={draft.desiredContractStartDate ?? ''}
                  onChange={(e) => {
                    setStartDateError(null);
                    setDraft({ ...draft, desiredContractStartDate: e.target.value });
                  }}
                  aria-invalid={startDateError !== null}
                  aria-describedby={startDateError ? 'desired-start-date-error' : undefined}
                  className="mt-1 rounded-md border border-brand-gray-300 px-3 py-2 text-sm focus:border-brand-blue focus:outline-none focus:ring-1 focus:ring-brand-blue"
                />
              </label>
              {startDateError && (
                <p id="desired-start-date-error" role="alert" className="text-xs text-danger">
                  {startDateError}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="rounded-md border border-brand-gray-300 px-4 py-2 text-sm font-semibold text-brand-gray-700 hover:bg-brand-gray-50"
              >
                이전
              </button>
              <button
                type="button"
                disabled={!draft.consultationDate || !draft.desiredContractStartDate}
                onClick={() => {
                  if (checkStartDate()) setStep(3);
                }}
                className="rounded-md bg-brand-black px-4 py-2 text-sm font-semibold text-white hover:bg-brand-gray-800 disabled:opacity-40"
              >
                다음 — 확인
              </button>
            </div>
          </div>
        )}

        {step === 3 && result && (
          <div className="space-y-5">
            <h2 className="text-lg font-bold text-brand-black">예약 결과</h2>
            <p className="text-sm text-brand-gray-700">
              {result.successCount > 0
                ? `${result.results.length}개 중 ${result.successCount}개 정류장이 예약되었습니다.`
                : '예약된 정류장이 없습니다.'}
            </p>

            <ul className="divide-y divide-brand-gray-100 rounded-md border border-brand-gray-200">
              {result.results.map((r) => (
                <li key={r.stopId} className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
                  <div>
                    <p className="font-semibold text-brand-black">{stopNameOf(r.stopId)}</p>
                    {!r.success && (
                      <p className="mt-0.5 text-xs text-danger">
                        {r.message ?? '예약하지 못했습니다.'}
                      </p>
                    )}
                    {r.success && r.holdExpiresAt && (
                      <p className="mt-0.5 text-xs text-brand-gray-500">
                        예약 유지 기한: {new Date(r.holdExpiresAt).toLocaleString('ko-KR')}
                      </p>
                    )}
                  </div>
                  <span
                    className={
                      r.success
                        ? 'shrink-0 rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-bold text-green-700'
                        : 'shrink-0 rounded-full bg-danger-soft px-2.5 py-0.5 text-xs font-bold text-danger'
                    }
                  >
                    {r.success ? '예약 완료' : '실패'}
                  </span>
                </li>
              ))}
            </ul>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onReselectFailed}
                className="rounded-md border border-brand-gray-300 px-4 py-2 text-sm font-semibold text-brand-gray-700 hover:bg-brand-gray-50"
              >
                정류장 다시 선택
              </button>
              {result.successCount > 0 && (
                <button
                  type="button"
                  onClick={() => router.replace('/reservation')}
                  className="rounded-md bg-brand-black px-4 py-2 text-sm font-semibold text-white hover:bg-brand-gray-800"
                >
                  내 예약 보기
                </button>
              )}
            </div>
          </div>
        )}

        {step === 3 && !result && (
          <div className="space-y-5">
            <h2 className="text-lg font-bold text-brand-black">3. 예약 확인</h2>

            <dl className="grid grid-cols-2 gap-y-2 rounded-md bg-brand-gray-50 p-4 text-sm">
              <dt className="text-brand-gray-500">선택 정류장</dt>
              <dd className="text-right font-semibold text-brand-black">
                {draft.stops.length}개
              </dd>
              <dt className="col-span-2 -mt-1 mb-1">
                <ul className="flex flex-wrap gap-1">
                  {draft.stops.map((s) => (
                    <li
                      key={s.id}
                      className="rounded-full border border-brand-gray-200 bg-white px-2.5 py-0.5 text-xs text-brand-black"
                    >
                      {s.name}
                    </li>
                  ))}
                </ul>
              </dt>
              <dt className="text-brand-gray-500">상담 희망일</dt>
              <dd className="text-right font-semibold text-brand-black">
                {draft.consultationDate ?? '—'}
              </dd>
              <dt className="text-brand-gray-500">계약 시작 희망일</dt>
              <dd className="text-right font-semibold text-brand-black">
                {draft.desiredContractStartDate ?? '—'}
              </dd>
            </dl>

            {submitError && (
              <div className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
                {submitError}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="rounded-md border border-brand-gray-300 px-4 py-2 text-sm font-semibold text-brand-gray-700 hover:bg-brand-gray-50"
              >
                이전
              </button>
              <button
                type="button"
                onClick={onSubmitReservation}
                disabled={submitting}
                className="rounded-md bg-brand-blue px-4 py-2 text-sm font-bold text-white hover:bg-brand-blue/90 disabled:opacity-50"
              >
                {submitting ? '예약하는 중…' : '예약하기'}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
