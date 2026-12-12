import { stopNumberLabel, type Stop } from '@/lib/api/stop-model';

/**
 * 정류장 번호 표시. 사람이 찾는 정류장 번호(ARS)를 위에, 9자리 표준 정류소 ID를 아래에 작게 보여 준다.
 * 정류장 번호가 없으면(`null`) "번호 없음"을 흐리게 표시하고, 응답에 번호가 없으면(`undefined`) ID만 보여 준다.
 */
export default function StopNumber({ stop }: { stop: Pick<Stop, 'stopId'> & { arsNo?: string | null } }) {
  if (stop.arsNo === undefined) {
    return <span className="font-mono text-xs text-brand-black">{stop.stopId}</span>;
  }
  return (
    <span className="inline-flex flex-col leading-tight">
      <span className={`font-mono text-xs ${stop.arsNo ? 'text-brand-black' : 'text-brand-gray-400'}`}>
        {stopNumberLabel(stop)}
      </span>
      <span className="font-mono text-[11px] text-brand-gray-400">
        <span className="sr-only">표준 정류소 ID </span>
        {stop.stopId}
      </span>
    </span>
  );
}
