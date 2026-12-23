const KST_OFFSET = '+09:00';

/**
 * date picker 값(YYYY-MM-DD)을 LocalDate 문자열로 변환한다.
 * 백엔드 DTO의 LocalDate 타입 필드에 사용.
 */
export function toApiLocalDate(value: string): string {
  return value.slice(0, 10);
}

/**
 * date picker 값(YYYY-MM-DD)과 시각 문자열(HH:mm:ss)을 OffsetDateTime 문자열로 변환한다.
 * 백엔드 DTO의 OffsetDateTime 타입 필드에 사용.
 * 한국 운영 기준 오프셋(+09:00)을 고정 적용한다.
 */
export function toApiOffsetDateTime(dateStr: string, time = '00:00:00'): string {
  return `${dateStr.slice(0, 10)}T${time}${KST_OFFSET}`;
}

const LOCAL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** `YYYY-MM-DD` 형식이고 달력에 있는 날짜인지 확인한다(2월 30일 등은 거절). */
export function isValidLocalDate(value: string): boolean {
  const match = LOCAL_DATE_PATTERN.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/**
 * 한국 시간 기준 오늘(YYYY-MM-DD). 적용 시작일처럼 "오늘·내일 이후"를 가르는 LocalDate 비교에 쓴다.
 * `toISOString()` 은 UTC 날짜라 한국 시간 오전 9시 전에는 하루 전날이 나오므로 쓰지 않는다.
 */
export function kstToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(now);
}

/** LocalDate 문자열(YYYY-MM-DD)에 일수를 더한다. 시간대와 무관하게 달력 날짜만 계산한다. */
export function addDaysToLocalDate(value: string, days: number): string {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/**
 * 백엔드 OffsetDateTime 응답값을 Date 객체로 변환한다.
 * 표시용(toLocaleString 등) 변환에 사용.
 */
export function fromApiOffsetDateTime(value: string): Date {
  return new Date(value);
}

const KST_DATE_TIME_FORMAT = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

/** 일시를 한국 시간 `YYYY-MM-DD HH:mm`으로 보여 준다. 브라우저 시간대와 상관없다. 없거나 날짜가 아니면 `—`. */
export function formatKstDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = fromApiOffsetDateTime(value);
  return Number.isNaN(date.getTime()) ? '—' : KST_DATE_TIME_FORMAT.format(date);
}
