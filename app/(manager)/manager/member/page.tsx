'use client';

import Link from 'next/link';
import useSWR from 'swr';
import { useState } from 'react';
import PageHeader from '@/components/common/PageHeader';
import DataTable, { type DataTableColumn } from '@/components/common/DataTable';
import Pagination from '@/components/common/Pagination';
import PageSizeSelect, { DEFAULT_PAGE_SIZE } from '@/components/common/PageSizeSelect';
import EmptyState from '@/components/common/EmptyState';
import Modal from '@/components/common/Modal';
import PartnerMemberList from '@/components/manager/member/PartnerMemberList';
import ResetPasswordPanel from '@/components/manager/member/ResetPasswordPanel';
import PartnerAccountCreateDrawer, { type PartnerAccountCreated } from '@/components/manager/sales/agency/PartnerAccountCreateDrawer';
import { SALES_AGENCY_NAV, salesAgencyHref } from '@/constants/navigation';
import { usePartnerMembersRefresh } from '@/hooks/manager/usePartnerMembers';
import { useNavItemAccess } from '@/hooks/useNavItemAccess';
import {
  AdminMemberService,
  MEMBER_TYPE_LABEL,
  MEMBER_STATUS_LABEL,
  type MemberType,
  type MemberStatus,
  type MemberSearchItem,
  type CreateAdminMemberRequest,
} from '@/lib/api/member';
import { toApiOffsetDateTime } from '@/lib/api/date-serializer';
import { extractApiError } from '@/lib/api/result-codes';
import { memberPasswordResetAccess } from '@/lib/auth/member-password-reset';
import { passwordPathFor } from '@/lib/auth/site';
import { EMAIL_MAX_LENGTH, newPasswordSchema } from '@/lib/auth/validation';
import { useAuthStore } from '@/store/useAuthStore';


type Tab = 'admin' | 'user' | 'partner';

/** 검색 버튼으로 확정된 조회 조건. 입력 중인 값과 분리해서 보관한다. */
type AppliedFilters = {
  keyword: string;
  status: string;
  type: string;
  businessNumber: string;
  createdFrom: string;
  createdTo: string;
};

const EMPTY_FILTERS: AppliedFilters = {
  keyword: '',
  status: '',
  type: '',
  businessNumber: '',
  createdFrom: '',
  createdTo: '',
};

const hasAnyFilter = (f: AppliedFilters) =>
  !!(f.keyword || f.status || f.type || f.businessNumber || f.createdFrom || f.createdTo);

// ─── 상수 ──────────────────────────────────────────────────────────────────────

const ADMIN_TYPES: MemberType[] = ['ADMIN_USER', 'ADMIN_MASTER', 'ADMIN_DEVELOPER'];
const USER_TYPES: MemberType[] = ['MEMBER', 'BUSINESS'];
const ALL_STATUSES: MemberStatus[] = ['ACTIVE', 'INACTIVE', 'SUSPENDED', 'WITHDRAWN'];

const STATUS_BADGE: Record<MemberStatus, string> = {
  ACTIVE: 'bg-green-100 text-green-700',
  INACTIVE: 'bg-brand-gray-100 text-brand-gray-500',
  SUSPENDED: 'bg-red-100 text-red-700',
  WITHDRAWN: 'bg-brand-gray-100 text-brand-gray-400',
};

// ─── 유틸 ──────────────────────────────────────────────────────────────────────

function fmtDatetime(iso: string | undefined) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('ko-KR', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  });
}

function ErrorBox({ message }: { message: string }) {
  return (
    <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      {message}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const cls = STATUS_BADGE[status as MemberStatus] ?? 'bg-brand-gray-100 text-brand-gray-500';
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}>
      {MEMBER_STATUS_LABEL[status as MemberStatus] ?? status}
    </span>
  );
}

// ─── 메인 페이지 ───────────────────────────────────────────────────────────────

export default function ManagerMemberPage() {
  const [tab, setTab] = useState<Tab>('admin');
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [businessNumber, setBusinessNumber] = useState('');
  const [createdFrom, setCreatedFrom] = useState('');
  const [createdTo, setCreatedTo] = useState('');
  const [applied, setApplied] = useState<AppliedFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showPartnerCreate, setShowPartnerCreate] = useState(false);
  const [partnerCreated, setPartnerCreated] = useState<PartnerAccountCreated | null>(null);
  const canManagePartner = useNavItemAccess(SALES_AGENCY_NAV);
  const refreshPartnerMembers = usePartnerMembersRefresh();

  const { data: result, isLoading: loading, error: listError, mutate: load } = useSWR(
    tab === 'partner' ? null : (['admin-member-search', tab, page, pageSize, applied] as const),
    ([, tab, page, pageSize, applied]) => {
      const params = {
        page,
        size: pageSize,
        ...(applied.keyword ? { keyword: applied.keyword } : {}),
        ...(applied.status ? { status: applied.status as MemberStatus } : {}),
        ...(applied.type ? { type: applied.type as MemberType } : {}),
        ...(tab === 'user' && applied.businessNumber ? { businessNumber: applied.businessNumber } : {}),
        ...(applied.createdFrom ? { createdFrom: toApiOffsetDateTime(applied.createdFrom) } : {}),
        ...(applied.createdTo ? { createdTo: toApiOffsetDateTime(applied.createdTo, '23:59:59.999999') } : {}),
      };
      return tab === 'admin' ? AdminMemberService.searchAdmins(params) : AdminMemberService.searchUsers(params);
    },
  );
  const error = listError && extractApiError(listError, '회원 목록을 불러오지 못했습니다.');

  /** 동일 조건에서 검색을 누르면 현재 목록을 다시 조회한다. */
  const applyDraft = () => {
    const filters = {
      keyword: keyword.trim(),
      status: statusFilter,
      type: typeFilter,
      businessNumber: businessNumber.trim(),
      createdFrom,
      createdTo,
    };
    if (page === 0 && Object.entries(filters).every(([key, value]) => applied[key as keyof AppliedFilters] === value)) {
      void load();
    }
    setApplied(filters);
    setPage(0);
  };

  const clearDraft = () => {
    setKeyword('');
    setStatusFilter('');
    setTypeFilter('');
    setBusinessNumber('');
    setCreatedFrom('');
    setCreatedTo('');
  };

  const onTabChange = (next: Tab) => {
    setTab(next);
    setPage(0);
    clearDraft();
    setApplied(EMPTY_FILTERS);
  };

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    applyDraft();
  };

  const onReset = () => {
    clearDraft();
    setApplied(EMPTY_FILTERS);
    setPage(0);
  };

  const typeOptions = tab === 'admin' ? ADMIN_TYPES : USER_TYPES;
  const hasDraft = !!(keyword || statusFilter || typeFilter || businessNumber || createdFrom || createdTo);
  const hasFilter = hasAnyFilter(applied);

  const columns: DataTableColumn<MemberSearchItem>[] = [
    {
      key: 'name',
      header: '이름 / 아이디',
      cell: (r) => (
        <div>
          <p className="font-semibold text-brand-black">{r.memberName}</p>
          <p className="text-xs text-brand-gray-500">{r.loginId}</p>
        </div>
      ),
    },
    {
      key: 'email',
      header: '이메일',
      cell: (r) => <span className="text-sm text-brand-gray-700">{r.email}</span>,
    },
    {
      key: 'type',
      header: '유형',
      width: '130px',
      cell: (r) => (
        <span className="text-xs font-semibold text-brand-gray-600">
          {MEMBER_TYPE_LABEL[r.memberType] ?? r.memberType}
        </span>
      ),
    },
    {
      key: 'status',
      header: '상태',
      width: '80px',
      align: 'center',
      cell: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'createdAt',
      header: '가입일',
      width: '140px',
      cell: (r) => (
        <span className="text-xs text-brand-gray-500">{fmtDatetime(r.createdAt)}</span>
      ),
    },
  ];

  const partnerCreateButton = canManagePartner && (
    <button
      type="button"
      onClick={() => {
        setPartnerCreated(null);
        setShowPartnerCreate(true);
      }}
      className="rounded-md border border-brand-blue bg-white px-4 py-2 text-sm font-semibold text-brand-blue hover:bg-brand-blue-soft"
    >
      + 파트너 계정 만들기
    </button>
  );

  return (
    <>
      <PageHeader
        title="회원 관리"
        description="관리자·일반·파트너 회원을 검색하고 상태를 관리합니다."
      />

      {/* 탭 */}
      <div className="flex gap-0 rounded-lg border border-brand-gray-200 bg-brand-gray-50 p-1 w-fit">
        {([['admin', '관리자 회원'], ['user', '일반 회원'], ...(canManagePartner ? [['partner', '파트너 회원']] : [])] as [Tab, string][]).map(([t, label]) => (
          <button
            key={t}
            type="button"
            onClick={() => onTabChange(t)}
            className={`rounded-md px-4 py-1.5 text-sm font-semibold transition-colors ${
              tab === t
                ? 'bg-white text-brand-black shadow-sm'
                : 'text-brand-gray-500 hover:text-brand-gray-700'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {partnerCreated && (
        <p role="status" className="rounded-md border border-success/30 bg-success-soft px-3 py-2 text-sm text-success-strong">
          {partnerCreated.message}{' '}
          <Link href={salesAgencyHref(partnerCreated.agencyId)} className="font-semibold underline">
            파트너 상세에서 보기
          </Link>
        </p>
      )}

      {tab === 'partner' ? (
        <PartnerMemberList renderStatus={(status) => <StatusBadge status={status} />} actions={partnerCreateButton} />
      ) : (
        <>
          <form onSubmit={onSearch} className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-brand-gray-600">검색어</label>
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="이름·아이디·이메일"
                className="rounded-md border border-brand-gray-200 bg-white px-3 py-2 text-sm focus:border-brand-blue focus:outline-none w-48"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-brand-gray-600">상태</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-md border border-brand-gray-200 bg-white px-3 py-2 text-sm focus:border-brand-blue focus:outline-none"
              >
                <option value="">전체</option>
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s}>{MEMBER_STATUS_LABEL[s]}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-brand-gray-600">유형</label>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="rounded-md border border-brand-gray-200 bg-white px-3 py-2 text-sm focus:border-brand-blue focus:outline-none"
              >
                <option value="">전체</option>
                {typeOptions.map((t) => (
                  <option key={t} value={t}>{MEMBER_TYPE_LABEL[t]}</option>
                ))}
              </select>
            </div>

            {tab === 'user' && (
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-brand-gray-600">사업자번호</label>
                <input
                  type="text"
                  value={businessNumber}
                  onChange={(e) => setBusinessNumber(e.target.value)}
                  placeholder="000-00-00000"
                  className="rounded-md border border-brand-gray-200 bg-white px-3 py-2 text-sm focus:border-brand-blue focus:outline-none w-36"
                />
              </div>
            )}

            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-brand-gray-600">가입일(부터)</label>
              <input
                type="date"
                value={createdFrom}
                onChange={(e) => setCreatedFrom(e.target.value)}
                className="rounded-md border border-brand-gray-200 bg-white px-3 py-2 text-sm focus:border-brand-blue focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-brand-gray-600">가입일(까지)</label>
              <input
                type="date"
                value={createdTo}
                onChange={(e) => setCreatedTo(e.target.value)}
                className="rounded-md border border-brand-gray-200 bg-white px-3 py-2 text-sm focus:border-brand-blue focus:outline-none"
              />
            </div>

            <div className="flex items-end gap-2">
              <button
                type="submit"
                className="rounded-md bg-brand-black px-4 py-2 text-sm font-semibold text-white hover:opacity-80"
              >
                검색
              </button>
              {(hasDraft || hasFilter) && (
                <button
                  type="button"
                  onClick={onReset}
                  className="text-xs text-brand-gray-500 hover:underline"
                >
                  초기화
                </button>
              )}
            </div>

            <div className="ml-auto flex flex-wrap items-end gap-3">
              {partnerCreateButton}
              {tab === 'admin' && (
                <button
                  type="button"
                  onClick={() => setShowCreate(true)}
                  className="rounded-md bg-brand-blue px-4 py-2 text-sm font-semibold text-white hover:opacity-80"
                >
                  + 관리자 계정 만들기
                </button>
              )}
              <PageSizeSelect
                value={pageSize}
                onChange={(s) => { setPage(0); setPageSize(s); }}
              />
            </div>
          </form>

          {error && <ErrorBox message={error} />}

          <DataTable
            columns={columns}
            rows={result?.content ?? []}
            rowKey={(r) => r.memberId}
            loading={loading}
            onRowClick={(r) => setSelectedId(r.memberId)}
            empty={
              <EmptyState
                title="회원이 없습니다."
                description={hasFilter ? '검색 조건을 변경하거나 초기화해보세요.' : '아직 등록된 회원이 없습니다.'}
              />
            }
          />

          {result && (
            <div className="flex items-center justify-between text-xs text-brand-gray-500">
              <span>
                전체 {result.totalElements.toLocaleString()}명 · {result.page + 1} / {result.totalPages}페이지
              </span>
              <Pagination page={result.page} totalPages={result.totalPages} onChange={setPage} />
            </div>
          )}
        </>
      )}

      {selectedId && (
        <MemberDetailModal
          key={selectedId}
          memberId={selectedId}
          onClose={() => setSelectedId(null)}
          onUpdated={load}
        />
      )}

      {showCreate && (
        <CreateAdminModal
          onClose={() => setShowCreate(false)}
          onCreated={() => { setShowCreate(false); load(); }}
        />
      )}

      {showPartnerCreate && (
        <PartnerAccountCreateDrawer
          onClose={() => setShowPartnerCreate(false)}
          onCreated={(created) => {
            setShowPartnerCreate(false);
            setPartnerCreated(created);
            onTabChange('partner');
            void refreshPartnerMembers();
          }}
        />
      )}
    </>
  );
}

// ─── 회원 상세 모달 ───────────────────────────────────────────────────────────

type MemberAction = 'suspend' | 'unsuspend' | 'logout' | 'resetPassword';

function MemberDetailModal({
  memberId,
  onClose,
  onUpdated,
}: {
  memberId: string;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [activeAction, setActiveAction] = useState<MemberAction | null>(null);
  const [doneMessage, setDoneMessage] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const { data, isLoading: loading, error: queryError, mutate: loadDetail } = useSWR(
    ['admin-member-detail', memberId] as const,
    ([, id]) => Promise.all([AdminMemberService.fullDetail(id), AdminMemberService.statusHistory(id)]),
  );
  const [detail, history] = data ?? [null, []];
  const myId = useAuthStore((s) => s.user?.id);
  const resetAccess = detail
    ? memberPasswordResetAccess({ id: memberId, memberType: detail.memberType, status: detail.status }, myId)
    : 'unavailable';
  const error = queryError && extractApiError(queryError, '회원 정보를 불러오지 못했습니다.');

  const toggleAction = (action: MemberAction) => {
    setDoneMessage('');
    setActiveAction(activeAction === action ? null : action);
  };

  const handleSessionsEnded = (message: string) => {
    setActiveAction(null);
    setDoneMessage(message);
  };

  const handleActionDone = () => {
    setActiveAction(null);
    void loadDetail();
    onUpdated();
  };

  return (
    <Modal open onClose={onClose} title="회원 상세" size="lg">
      {loading ? (
        <p className="py-8 text-center text-sm text-brand-gray-400">불러오는 중…</p>
      ) : error ? (
        <ErrorBox message={error} />
      ) : detail ? (
        <div className="flex flex-col gap-5">
          {/* 기본 정보 */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-lg bg-brand-gray-50 p-4">
            <InfoRow label="이름" value={detail.memberName} />
            <InfoRow label="로그인 아이디" value={detail.loginId} />
            <InfoRow label="이메일" value={detail.email} />
            <InfoRow label="전화번호" value={detail.phoneNumber} />
            <InfoRow label="유형" value={MEMBER_TYPE_LABEL[detail.memberType] ?? detail.memberType} />
            <InfoRow label="상태" value={<StatusBadge status={detail.status} />} />
            {detail.businessNumber && (
              <InfoRow label="사업자번호" value={detail.businessNumber} />
            )}
            <InfoRow label="이메일 인증" value={detail.emailVerified ? '완료' : '미완료'} />
            <InfoRow label="가입일" value={fmtDatetime(detail.createdAt)} />
            <InfoRow label="수정일" value={fmtDatetime(detail.updatedAt)} />
          </div>

          {/* 역할/권한 */}
          <div className="rounded-lg border border-brand-gray-200 p-4">
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-brand-gray-500">역할 / 권한</p>
            <div className="flex items-center gap-3 flex-wrap">
              <span className="rounded-md bg-brand-blue/10 px-2.5 py-1 text-xs font-semibold text-brand-blue">
                {detail.role.displayName}
              </span>
              {detail.permissions.map((p) => (
                <span
                  key={p.id}
                  className="rounded-md bg-brand-gray-100 px-2.5 py-1 text-xs font-semibold text-brand-gray-600"
                >
                  {p.displayName}
                </span>
              ))}
              {detail.permissions.length === 0 && (
                <span className="text-sm text-brand-gray-400">권한 없음</span>
              )}
            </div>
          </div>

          {/* 상태 이력 (토글) */}
          <div>
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-gray-500 hover:text-brand-gray-700"
            >
              <span>상태 변경 이력 ({history.length})</span>
              <span>{showHistory ? '▲' : '▼'}</span>
            </button>
            {showHistory && (
              <div className="mt-2">
                {history.length === 0 ? (
                  <p className="text-sm text-brand-gray-400">이력이 없습니다.</p>
                ) : (
                  <ol className="flex flex-col gap-2">
                    {history.map((h) => (
                      <li
                        key={h.id}
                        className="rounded-md border border-brand-gray-200 bg-white px-4 py-3"
                      >
                        <div className="flex items-center gap-2 text-xs text-brand-gray-500">
                          <StatusBadge status={h.previousStatus} />
                          <span>→</span>
                          <StatusBadge status={h.newStatus} />
                          <span className="ml-auto">{fmtDatetime(h.createdAt)}</span>
                        </div>
                        {h.reason && (
                          <p className="mt-1.5 text-sm text-brand-gray-700">{h.reason}</p>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}
          </div>

          {/* 액션 */}
          {detail.status !== 'WITHDRAWN' && (
            <div className="flex flex-wrap gap-2 border-t border-brand-gray-200 pt-4">
              {detail.status !== 'SUSPENDED' ? (
                <button
                  type="button"
                  onClick={() => toggleAction('suspend')}
                  className={`rounded-md border px-3 py-1.5 text-sm font-semibold transition-colors ${
                    activeAction === 'suspend'
                      ? 'border-red-500 bg-red-500 text-white'
                      : 'border-red-300 bg-white text-red-600 hover:bg-red-50'
                  }`}
                >
                  계정 정지
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => toggleAction('unsuspend')}
                  className={`rounded-md border px-3 py-1.5 text-sm font-semibold transition-colors ${
                    activeAction === 'unsuspend'
                      ? 'border-green-600 bg-green-600 text-white'
                      : 'border-green-500 bg-white text-green-600 hover:bg-green-50'
                  }`}
                >
                  정지 해제
                </button>
              )}
              <button
                type="button"
                onClick={() => toggleAction('logout')}
                className={`rounded-md border px-3 py-1.5 text-sm font-semibold transition-colors ${
                  activeAction === 'logout'
                    ? 'border-red-500 bg-red-500 text-white'
                    : 'border-red-300 bg-white text-red-600 hover:bg-red-50'
                }`}
              >
                강제 로그아웃
              </button>
              {resetAccess !== 'unavailable' && (
                <button
                  type="button"
                  onClick={() => toggleAction('resetPassword')}
                  disabled={resetAccess === 'self'}
                  aria-describedby={resetAccess === 'self' ? 'reset-password-self' : undefined}
                  className={`rounded-md border px-3 py-1.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    activeAction === 'resetPassword'
                      ? 'border-red-500 bg-red-500 text-white'
                      : 'border-red-300 bg-white text-red-600 enabled:hover:bg-red-50'
                  }`}
                >
                  비밀번호 초기화
                </button>
              )}
              {resetAccess === 'self' && (
                <p id="reset-password-self" className="w-full text-xs text-brand-gray-500">
                  본인 비밀번호는 초기화할 수 없습니다.{' '}
                  <Link href={passwordPathFor('admin')} className="text-brand-blue hover:underline">
                    비밀번호 변경
                  </Link>
                  을 이용하세요.
                </p>
              )}
            </div>
          )}
          {doneMessage && (
            <p role="status" className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
              {doneMessage}
            </p>
          )}

          {activeAction === 'suspend' && (
            <SuspendPanel
              memberId={memberId}
              onDone={handleActionDone}
              onCancel={() => setActiveAction(null)}
            />
          )}
          {activeAction === 'unsuspend' && (
            <UnsuspendPanel
              memberId={memberId}
              onDone={handleActionDone}
              onCancel={() => setActiveAction(null)}
            />
          )}
          {activeAction === 'logout' && (
            <ForceLogoutPanel
              memberId={memberId}
              loginId={detail.loginId}
              onDone={() => handleSessionsEnded('모든 기기에서 로그아웃했습니다.')}
              onCancel={() => setActiveAction(null)}
            />
          )}
          {activeAction === 'resetPassword' && (
            <ResetPasswordPanel
              memberId={memberId}
              loginId={detail.loginId}
              suspended={detail.status === 'SUSPENDED'}
              onDone={() =>
                handleSessionsEnded('비밀번호를 초기화하고 모든 기기에서 로그아웃했습니다. 임시 비밀번호를 회원에게 직접 알려 주세요.')
              }
              onCancel={() => setActiveAction(null)}
            />
          )}
        </div>
      ) : null}
    </Modal>
  );
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold text-brand-gray-500">{label}</p>
      <div className="mt-0.5 text-sm text-brand-black">{value}</div>
    </div>
  );
}

// ─── 정지 패널 ───────────────────────────────────────────────────────────────

function SuspendPanel({
  memberId,
  onDone,
  onCancel,
}: {
  memberId: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await AdminMemberService.suspend(memberId, { reason });
      onDone();
    } catch (e) {
      setError(extractApiError(e, '계정 정지에 실패했습니다.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="rounded-lg border border-red-200 bg-red-50 p-4">
      <p className="mb-3 text-xs font-bold uppercase tracking-wider text-red-600">계정 정지</p>
      {error && <div className="mb-2"><ErrorBox message={error} /></div>}
      <div className="flex flex-col gap-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-brand-gray-600">
            정지 사유 <span className="text-red-500">*</span>
          </label>
          <textarea
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder="이용약관 위반 등 정지 사유를 입력하세요"
            className="w-full resize-none rounded-md border border-brand-gray-200 bg-white px-3 py-2 text-sm focus:border-red-400 focus:outline-none"
          />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel}
            className="rounded-md border border-brand-gray-300 px-3 py-1.5 text-sm font-semibold text-brand-gray-700 hover:bg-brand-gray-100">
            취소
          </button>
          <button type="submit" disabled={saving || !reason.trim()}
            className="rounded-md bg-red-500 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50 hover:opacity-80">
            {saving ? '처리 중…' : '정지'}
          </button>
        </div>
      </div>
    </form>
  );
}

// ─── 정지 해제 패널 ───────────────────────────────────────────────────────────

function UnsuspendPanel({
  memberId,
  onDone,
  onCancel,
}: {
  memberId: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await AdminMemberService.unsuspend(memberId, { reason });
      onDone();
    } catch (e) {
      setError(extractApiError(e, '정지 해제에 실패했습니다.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="rounded-lg border border-green-200 bg-green-50 p-4">
      <p className="mb-3 text-xs font-bold uppercase tracking-wider text-green-700">정지 해제</p>
      {error && <div className="mb-2"><ErrorBox message={error} /></div>}
      <div className="flex flex-col gap-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-brand-gray-600">
            해제 사유 <span className="text-red-500">*</span>
          </label>
          <textarea
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder="경고 조치 완료 후 해제 등 사유를 입력하세요"
            className="w-full resize-none rounded-md border border-brand-gray-200 bg-white px-3 py-2 text-sm focus:border-green-400 focus:outline-none"
          />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel}
            className="rounded-md border border-brand-gray-300 px-3 py-1.5 text-sm font-semibold text-brand-gray-700 hover:bg-brand-gray-100">
            취소
          </button>
          <button type="submit" disabled={saving || !reason.trim()}
            className="rounded-md bg-green-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50 hover:opacity-80">
            {saving ? '처리 중…' : '해제'}
          </button>
        </div>
      </div>
    </form>
  );
}

// ─── 강제 로그아웃 패널 ─────────────────────────────────────────────────────────

function ForceLogoutPanel({
  memberId,
  loginId,
  onDone,
  onCancel,
}: {
  memberId: string;
  loginId: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const isSelf = useAuthStore((s) => s.user?.id === memberId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const onConfirm = async () => {
    setSaving(true);
    setError('');
    try {
      await AdminMemberService.forceLogout(memberId);
      onDone();
    } catch (e) {
      setError(extractApiError(e, '강제 로그아웃에 실패했습니다.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-4">
      <p className="mb-3 text-xs font-bold uppercase tracking-wider text-red-600">강제 로그아웃</p>
      {error && <div className="mb-2"><ErrorBox message={error} /></div>}
      <p className="text-sm text-brand-gray-700">
        <span className="font-semibold">{loginId}</span> 회원을 모든 기기에서 로그아웃시킬까요? 계정은 정지되지 않아 다시 로그인할 수 있습니다.
        {isSelf && <span className="mt-1 block font-semibold text-red-600">본인 계정입니다. 실행하면 지금 이 화면도 로그아웃됩니다.</span>}
      </p>
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" onClick={onCancel}
          className="rounded-md border border-brand-gray-300 px-3 py-1.5 text-sm font-semibold text-brand-gray-700 hover:bg-brand-gray-100">
          취소
        </button>
        <button type="button" onClick={onConfirm} disabled={saving}
          className="rounded-md bg-red-500 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50 hover:opacity-80">
          {saving ? '처리 중…' : '로그아웃'}
        </button>
      </div>
    </div>
  );
}

// ─── 어드민 계정 생성 모달 ────────────────────────────────────────────────────

function CreateAdminModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState<CreateAdminMemberRequest>({
    loginId: '',
    password: '',
    email: '',
    phoneNumber: '',
    memberType: 'ADMIN_USER',
    memberName: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const set = (field: keyof CreateAdminMemberRequest, value: string) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const password = newPasswordSchema.safeParse(form.password);
    if (!password.success) {
      setError(password.error.issues[0].message);
      return;
    }
    setSaving(true);
    setError('');
    try {
      await AdminMemberService.createAdmin(form);
      onCreated();
    } catch (e) {
      setError(extractApiError(e, '계정을 만들지 못했습니다.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="관리자 계정 만들기" size="md">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        {error && <ErrorBox message={error} />}

        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="mb-1 block text-xs font-semibold text-brand-gray-600">
              이름 <span className="text-red-500">*</span>
            </label>
            <input
              required
              type="text"
              value={form.memberName}
              onChange={(e) => set('memberName', e.target.value)}
              placeholder="홍길동"
              maxLength={10}
              className="w-full rounded-md border border-brand-gray-200 px-3 py-2 text-sm focus:border-brand-blue focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-brand-gray-600">
              로그인 아이디 <span className="text-red-500">*</span>
            </label>
            <input
              required
              type="text"
              value={form.loginId}
              onChange={(e) => set('loginId', e.target.value)}
              placeholder="admin_user01"
              minLength={4}
              maxLength={50}
              pattern="^[a-zA-Z0-9_]+$"
              className="w-full rounded-md border border-brand-gray-200 px-3 py-2 text-sm focus:border-brand-blue focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-brand-gray-600">
              비밀번호 <span className="text-red-500">*</span>
            </label>
            <input
              required
              type="password"
              value={form.password}
              onChange={(e) => set('password', e.target.value)}
              placeholder="8자 이상, 영문+숫자+특수문자"
              minLength={8}
              className="w-full rounded-md border border-brand-gray-200 px-3 py-2 text-sm focus:border-brand-blue focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-brand-gray-600">
              이메일 <span className="text-red-500">*</span>
            </label>
            <input
              required
              type="email"
              value={form.email}
              onChange={(e) => set('email', e.target.value)}
              placeholder="admin@example.com"
              maxLength={EMAIL_MAX_LENGTH}
              className="w-full rounded-md border border-brand-gray-200 px-3 py-2 text-sm focus:border-brand-blue focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-brand-gray-600">
              전화번호 <span className="text-red-500">*</span>
            </label>
            <input
              required
              type="text"
              value={form.phoneNumber}
              onChange={(e) => set('phoneNumber', e.target.value)}
              placeholder="01012345678"
              pattern="^01[016789]\d{7,8}$"
              className="w-full rounded-md border border-brand-gray-200 px-3 py-2 text-sm focus:border-brand-blue focus:outline-none"
            />
          </div>

          <div className="col-span-2">
            <label className="mb-1 block text-xs font-semibold text-brand-gray-600">
              유형 <span className="text-red-500">*</span>
            </label>
            <select
              value={form.memberType}
              onChange={(e) => set('memberType', e.target.value)}
              className="w-full rounded-md border border-brand-gray-200 px-3 py-2 text-sm focus:border-brand-blue focus:outline-none"
            >
              <option value="ADMIN_USER">관리자</option>
              <option value="ADMIN_MASTER">마스터 관리자</option>
              <option value="ADMIN_DEVELOPER">개발자 관리자</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-brand-gray-200 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-brand-gray-300 px-4 py-2 text-sm font-semibold text-brand-gray-700 hover:bg-brand-gray-100"
          >
            취소
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-brand-blue px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 hover:opacity-80"
          >
            {saving ? '만드는 중…' : '계정 만들기'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
