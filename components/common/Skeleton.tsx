/** 불러오는 중 자리. 움직임을 줄인 환경에서는 깜빡이지 않는다. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`rounded-md bg-brand-gray-100 motion-safe:animate-pulse ${className}`} />;
}

/** 줄 몇 개짜리 불러오는 중 묶음. 화면 읽기 프로그램에는 `label` 을 알린다. */
export default function SkeletonBlock({ lines = 3, label = '불러오는 중' }: { lines?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-2">
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} className={`h-4 ${index === 0 ? 'w-2/5' : index % 2 ? 'w-full' : 'w-4/5'}`} />
      ))}
    </div>
  );
}
