const DECIMAL_PATTERN = /^-?\d+(\.\d+)?$/;

const isCoordinate = (value: string | undefined, limit: number): value is string =>
  value !== undefined && DECIMAL_PATTERN.test(value) && Math.abs(Number(value)) <= limit;

/**
 * 카카오맵 링크 `https://map.kakao.com/link/map/{이름},{위도},{경도}`. `yCrd`가 위도, `xCrd`가 경도다(순서를 바꾸면 엉뚱한 곳이 열린다).
 * 이름은 `encodeURIComponent`로 바꾼다(쉼표도 `%2C`). 좌표가 없거나 숫자가 아니거나 범위(위도 ±90, 경도 ±180)를 벗어나면 `null`.
 */
export function kakaoMapUrl(stop: { stopName: string; xCrd?: string; yCrd?: string }): string | null {
  const { stopName, xCrd, yCrd } = stop;
  if (!isCoordinate(yCrd, 90) || !isCoordinate(xCrd, 180)) return null;
  return `https://map.kakao.com/link/map/${encodeURIComponent(stopName)},${yCrd},${xCrd}`;
}
