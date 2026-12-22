'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import FormField, { TextInput } from '@/components/common/FormField';
import { useContractTargets, useRevalidateContractTargets } from '@/hooks/manager/contract-target/useContractTargets';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import type { ContractTarget } from '@/lib/api/contract-target-model';
import { QueryError, rowActionButton, secondaryButton } from '../sales/shared';
import { ContractTargetCreateDrawer, ContractTargetMeta } from './ContractTargetForms';

/** 고른 계약 대상. 확정 정보에서 열면 이름과 ID만 안다. */
export type PickedContractTarget = Pick<ContractTarget, 'id' | 'name'> & Partial<Pick<ContractTarget, 'businessNo' | 'address'>>;

/** 한 번에 보여 줄 후보 수. 더 찾으려면 검색어를 고친다. */
const RESULT_SIZE = 10;

/**
 * 확정 드로어의 계약 대상 고르기: 사용 중인 대상만 이름·사업자등록번호·주소로 찾아 고른다(검색어가 없으면 최근 등록순).
 * 처음 검색어(`initialKeyword`)가 있으면 그 말로 찾은 채 연다(신청한 병원명). "새로 등록"은 등록 드로어를 겹쳐 열고,
 * 등록하거나 비슷한 기존 대상을 고르면 바로 그 대상이 선택된다. 검색 칸의 id는 `inputId`다(폼 오류에서 포커스를 옮긴다).
 */
export default function ContractTargetPicker({
  inputId,
  selected,
  initialKeyword = '',
  error,
  disabled,
  onSelect,
}: {
  inputId: string;
  selected: PickedContractTarget | null;
  initialKeyword?: string;
  error?: string;
  disabled?: boolean;
  onSelect: (target: PickedContractTarget) => void;
}) {
  const [keyword, setKeyword] = useState(initialKeyword);
  const [creating, setCreating] = useState(false);
  const searched = useDebouncedValue(keyword.trim());
  // 앞 검색어의 결과를 새 검색어 제목 아래 보이지 않게 앞 목록을 쥐지 않는다(받는 동안은 "찾는 중").
  const { data, error: listError, isValidating, mutate } = useContractTargets(
    { keyword: searched, status: 'ACTIVE', size: RESULT_SIZE },
    { keepPreviousData: false },
  );
  const revalidate = useRevalidateContractTargets();

  const pick = (target: PickedContractTarget) => {
    setCreating(false);
    onSelect(target);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-md border border-brand-gray-200 bg-brand-gray-50 px-3 py-2 text-sm" aria-live="polite">
        {selected ? (
          <>
            <p className="text-xs font-semibold text-brand-gray-500">고른 계약 대상</p>
            <p className="font-semibold text-brand-black">{selected.name}</p>
            {(selected.businessNo || selected.address) && <ContractTargetMeta target={selected} />}
          </>
        ) : (
          <p className="text-brand-gray-600">아직 고르지 않았습니다. 아래에서 찾아 고르거나 새로 등록하세요.</p>
        )}
      </div>

      <FormField label="계약 대상 찾기" htmlFor={inputId} required error={error} hint="사용 중인 대상만 고를 수 있습니다.">
        <div className="flex gap-2">
          <TextInput
            id={inputId}
            type="search"
            value={keyword}
            maxLength={100}
            disabled={disabled}
            placeholder="이름·사업자등록번호·주소"
            className="min-w-0 flex-1"
            onChange={(event) => setKeyword(event.target.value)}
            // 확정 폼 안에 있어 Enter가 확정 확인을 보내지 않게 한다. 검색은 적는 대로 된다.
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.preventDefault();
            }}
          />
          <button
            type="button"
            disabled={disabled}
            onClick={() => setCreating(true)}
            className={`inline-flex shrink-0 items-center gap-1 ${secondaryButton}`}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            새로 등록
          </button>
        </div>
      </FormField>

      {listError && !data && (
        <QueryError error={listError} fallback="계약 대상을 불러오지 못했습니다." onRetry={() => void mutate()} />
      )}
      {!data && !listError && (
        <p className="text-xs text-brand-gray-500" aria-live="polite">
          {searched ? `"${searched}" 찾는 중…` : '최근 등록한 대상을 불러오는 중…'}
        </p>
      )}
      {data && (
        <div className="flex flex-col gap-1">
          <p className="text-xs text-brand-gray-500" aria-live="polite">
            {searched ? `"${searched}" 검색 결과` : '최근 등록한 대상'} {data.totalElements.toLocaleString('ko-KR')}곳
            {data.totalElements > data.content.length && ` 가운데 ${data.content.length}곳`}
            {isValidating ? ' · 불러오는 중…' : ''}
          </p>
          {data.content.length === 0 ? (
            <p className="rounded-md border border-dashed border-brand-gray-200 px-3 py-3 text-sm text-brand-gray-600">
              찾는 대상이 없습니다. 검색어를 바꾸거나 새로 등록하세요.
            </p>
          ) : (
            <ul aria-label="계약 대상 후보" className="flex max-h-64 flex-col divide-y divide-brand-gray-100 overflow-y-auto rounded-md border border-brand-gray-200">
              {data.content.map((target) => {
                const current = selected?.id === target.id;
                return (
                  <li key={target.id} className={`flex items-start justify-between gap-3 px-3 py-2 text-sm ${current ? 'bg-brand-blue-soft' : ''}`}>
                    <div className="min-w-0">
                      <p className="font-semibold text-brand-black">{target.name}</p>
                      <ContractTargetMeta target={target} />
                    </div>
                    <button
                      type="button"
                      disabled={disabled}
                      aria-pressed={current}
                      aria-label={`${target.name} 고르기`}
                      onClick={() => pick(target)}
                      className={`${rowActionButton} shrink-0 ${current ? 'text-brand-gray-600' : 'text-brand-blue hover:bg-white'}`}
                    >
                      {current ? '고름' : '고르기'}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {creating && (
        <ContractTargetCreateDrawer
          initialName={keyword.trim()}
          useLabel="이 대상 쓰기"
          onClose={() => setCreating(false)}
          onUseExisting={pick}
          onCreated={async (target) => {
            pick(target);
            await revalidate();
          }}
        />
      )}
    </div>
  );
}
