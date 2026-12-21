'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import PageHeader from '@/components/common/PageHeader';
import { SALES_AGENCY_NAV } from '@/constants/navigation';
import { useGradeTables } from '@/hooks/manager/stop-grade/useStopGrade';
import type { GradeTable } from '@/lib/api/grade-model';
import { formatCount } from '@/lib/api/sales-model';
import { Notice } from '../sales/version/VersionCompare';
import ExistingSalePanel from './ExistingSalePanel';
import GradeTablePanel from './GradeTablePanel';
import ManagedStopSection from './ManagedStopSection';
import RouteStopPanel from './RouteStopPanel';

type StepId = 1 | 2 | 3;

const stepsOf = (current: GradeTable | undefined): { id: StepId; title: string; state: string }[] => [
  { id: 1, title: '노선정류소 올리기', state: '등록되지 않은 정류장을 채웁니다' },
  {
    id: 2,
    title: '등급표 올리고 적용하기',
    state: current ? `적용 중: 기준일 ${current.baseDate}, ${formatCount(current.rowCount, '줄')}` : '적용 중인 등급표가 없습니다',
  },
  { id: 3, title: '기존 판매분 넣기', state: current ? '이미 팔린 정류장을 막습니다' : '2단계를 마친 뒤 합니다' },
];

/**
 * 정류장 등급 화면. 노선정류소 → 등급표 → 기존 판매분 순서로 올리고, 아래에서 관리 대상 정류장을 본다.
 * 단계를 옮겨도 올리는 중인 자료가 사라지지 않도록 세 단계를 모두 그려 두고 고른 것만 보여 준다.
 */
export default function StopGradeManager() {
  const { data: tables } = useGradeTables();
  const [step, setStep] = useState<StepId>(1);
  const stepsRef = useRef<HTMLOListElement>(null);
  const currentTable = tables?.find((table) => table.status === 'CURRENT');

  const goTo = (next: StepId) => {
    setStep(next);
    stepsRef.current?.querySelectorAll('button')[next - 1]?.focus();
  };

  return (
    <>
      <PageHeader title="정류장 등급" description="우리가 관리하는 정류장과 등급을 정합니다. 아래 세 단계를 차례로 진행하세요." />

      {tables && !currentTable && (
        <Notice tone="warning">적용 중인 등급표가 없어 지금은 어느 정류장도 부킹할 수 없습니다.</Notice>
      )}
      <Notice tone="info">
        <p>
          <span className="font-semibold">먼저</span>{' '}
          <Link href="/manager/stop" className="font-semibold text-brand-blue underline">
            정류장 관리
          </Link>
          에서 서울시 자료로 일괄 등록을 마쳐 주세요.
        </p>
        <p>
          <span className="font-semibold">파트너 계정은 3단계까지 마친 뒤</span>{' '}
          <Link href={SALES_AGENCY_NAV.href} className="font-semibold text-brand-blue underline">
            {SALES_AGENCY_NAV.label}
          </Link>{' '}
          메뉴에서 만듭니다. 판매분을 넣기 전에는 이미 팔린 정류장도 부킹할 수 있는 것으로 보입니다.
        </p>
      </Notice>

      <ol ref={stepsRef} className="grid gap-2 md:grid-cols-3">
        {stepsOf(currentTable).map(({ id, title, state }) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => setStep(id)}
              aria-current={step === id ? 'step' : undefined}
              className={`flex h-full w-full items-start gap-3 rounded-lg border bg-white px-4 py-3 text-left focus:outline-none focus:ring-2 focus:ring-brand-blue ${
                step === id ? 'border-brand-black' : 'border-brand-gray-200 hover:bg-brand-gray-50'
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  step === id ? 'bg-brand-black text-white' : 'bg-brand-gray-200 text-brand-gray-600'
                }`}
              >
                {id}
              </span>
              <span className="min-w-0">
                <span className={`block text-sm font-bold ${step === id ? 'text-brand-black' : 'text-brand-gray-600'}`}>{title}</span>
                <span className="mt-0.5 block text-xs tabular-nums text-brand-gray-500">{state}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>

      <div hidden={step !== 1}>
        <RouteStopPanel hasCurrentTable={currentTable != null} onNext={() => goTo(2)} />
      </div>
      <div hidden={step !== 2}>
        <GradeTablePanel onNext={() => goTo(3)} />
      </div>
      <div hidden={step !== 3}>
        <ExistingSalePanel hasCurrentTable={currentTable != null} />
      </div>

      <hr className="border-brand-gray-200" />
      <ManagedStopSection />
    </>
  );
}
