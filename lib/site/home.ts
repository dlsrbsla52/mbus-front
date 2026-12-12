/**
 * 공개 사이트 홈의 순수 로직: 정류장 안내 화면 모형의 순환과 자동 전환, 스크롤 등장 효과, 파트너 띠, 소개 영상 주소.
 * 화면 컴포넌트(.tsx)는 단위 테스트(Node)에서 읽지 못하므로 판단은 여기에 두고 `home.test.mjs`로 확인한다.
 */

/** 다음 슬라이드. 마지막 다음은 처음이다. */
export const nextIndex = (index: number, count: number): number => (count > 0 ? (index + 1) % count : 0);

/**
 * 자동 전환 여부. 사용자가 재생·정지 버튼을 눌렀으면(`manual`) 그대로 따르고,
 * 누르지 않았으면 `prefers-reduced-motion: reduce`일 때 멈춘 채로 시작한다.
 */
export const isAutoplaying = (manual: boolean | null, reducedMotion: boolean): boolean => manual ?? !reducedMotion;

/** 진행 막대 한 칸의 상태: 지나간 광고 · 지금 광고 · 다음 광고 */
export type SegmentState = 'done' | 'current' | 'upcoming';

export const segmentState = (index: number, current: number): SegmentState => {
  if (index < current) return 'done';
  return index === current ? 'current' : 'upcoming';
};

/**
 * 스크롤 등장 효과의 시작 상태. 움직임 줄이기 설정이거나, 처음 관찰할 때 이미 화면 안(또는 위)에 있으면
 * 효과 없이 그대로 둔다(`static`). 화면 아래에 있을 때만 숨겼다가(`hidden`) 들어오면 보인다(`shown`).
 */
export type RevealPhase = 'static' | 'hidden' | 'shown';

export const initialRevealPhase = (top: number, viewportHeight: number, reducedMotion: boolean): RevealPhase =>
  reducedMotion || top < viewportHeight ? 'static' : 'hidden';

/** 목록을 `rows`줄로 고르게 나눈다. 나머지는 앞줄이 하나씩 더 갖는다. */
export const splitIntoRows = <T>(items: readonly T[], rows: number): T[][] => {
  const count = Math.max(1, Math.floor(rows));
  const base = Math.floor(items.length / count);
  const extra = items.length % count;
  const result: T[][] = [];
  let start = 0;
  for (let row = 0; row < count; row += 1) {
    const size = base + (row < extra ? 1 : 0);
    result.push(items.slice(start, start + size));
    start += size;
  }
  return result;
};

/** 로고 띠 한 바퀴 시간. 항목 수에 비례해 띠가 길어도 같은 속도로 흐른다. */
export const marqueeDuration = (itemCount: number, secondsPerItem = 5): string =>
  `${Math.max(1, itemCount) * secondsPerItem}s`;

/**
 * YouTube 썸네일(`i.ytimg.com`). 홈은 이 이미지를 재생 버튼 배경으로만 쓰고, 누르기 전에는 iframe을 넣지 않는다.
 */
export const youtubeThumbnailUrl = (videoId: string): string =>
  `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/maxresdefault.jpg`;

/** 쿠키를 남기지 않는 YouTube 임베드 주소. 사용자가 재생을 눌러 넣을 때는 `autoplay`로 바로 재생한다. */
export const youtubeEmbedUrl = (videoId: string, autoplay = false): string => {
  const params = new URLSearchParams({ rel: '0', playsinline: '1' });
  if (autoplay) params.set('autoplay', '1');
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`;
};
