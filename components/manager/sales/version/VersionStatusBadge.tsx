import { VERSION_STATUS_LABEL, type VersionStatus } from '@/lib/api/sales-model';
import { CORRECTED_LABEL } from '@/lib/sales/timeline';

/** 상태별 색. 색만으로 알리지 않도록 늘 한국어 라벨과 함께 쓴다. 연한 배경 위 글자는 대비가 충분한 `-strong` 토큰이다. */
const STATUS_CLASS: Record<VersionStatus, string> = {
  SCHEDULED: 'bg-warning-soft text-warning-strong',
  CURRENT: 'bg-success-soft text-success-strong',
  PAST: 'bg-brand-gray-100 text-brand-gray-600',
};

const BADGE = 'inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold';

/**
 * 판 상태 배지(적용 예정·적용 중·지난 판). 같은 시작일에 나중 등록이 있어 적용되지 않는 판은 `corrected` 로
 * "정정됨"을 보인다. 판매자 유형 기간처럼 라벨이 다른 경우 `labels` 를 넘긴다.
 */
export default function VersionStatusBadge({
  status,
  corrected = false,
  labels = VERSION_STATUS_LABEL,
}: {
  status: VersionStatus | undefined;
  corrected?: boolean;
  labels?: Record<VersionStatus, string>;
}) {
  if (corrected) return <span className={`${BADGE} bg-brand-gray-100 text-brand-gray-600`}>{CORRECTED_LABEL}</span>;
  if (!status) return null;
  return <span className={`${BADGE} ${STATUS_CLASS[status]}`}>{labels[status]}</span>;
}
