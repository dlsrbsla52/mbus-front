import { toPageResult, type BackendPage, type PageResult } from './types';

/**
 * 파트너·판매 구역·등급표 응답을 화면 모델로 바꿀 때(`to…`) 칸을 확인해 꺼내는 함수.
 *
 * - 필수 칸이 없거나 `null`이거나 타입이 다르면 던진다. 빈 문자열은 그대로 받는다.
 * - 선택 칸이 없거나 `null`이면 결과에 그 칸을 만들지 않는다.
 * - 상태처럼 정해진 값은 모르는 값이 와도 그대로 넘긴다. 화면은 `이름표[값] ?? 값`으로 보여 준다.
 *
 * 숫자 칸에 글자(`'200'`)가 와도 던진다. BigDecimal이 글자로 오는 판매 정책 응답은 `sales-model.ts`의 `requireNumber`를 쓴다.
 */
export type ResponseFields = Readonly<Record<string, unknown>>;

const contractError = (detail: string) => new Error(`서버 응답 형식이 맞지 않습니다: ${detail}`);

/** 응답 한 건. 객체가 아니면 던진다. */
export function requireFields(raw: unknown, name: string): ResponseFields {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw contractError(`${name} 응답이 없거나 모양이 다릅니다.`);
  return raw as ResponseFields;
}

export function requireText<T extends string = string>(fields: ResponseFields, key: string): T {
  const value = fields[key];
  if (typeof value !== 'string') throw contractError(`${key} 값이 없거나 글자가 아닙니다.`);
  return value as T;
}

export function requireNumber(fields: ResponseFields, key: string): number {
  const value = fields[key];
  if (typeof value !== 'number') throw contractError(`${key} 값이 없거나 숫자가 아닙니다.`);
  return value;
}

/**
 * 금액 칸(BigDecimal). 숫자(`12345`)나 숫자 글자(`'12345.00'`)를 숫자로 읽는다.
 * 없거나 `null`이거나, 빈 글자·공백뿐이거나, 숫자로 읽을 수 없는 글자(`'abc'`, `'12,345'`)이거나, 숫자·글자가 아니면 던진다.
 * 0은 그대로 받는다(값이 0보다 커야 하는지는 화면 규칙이 아니라 서버가 정한다).
 */
export function requireAmount(fields: ResponseFields, key: string): number {
  const value = fields[key];
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value.trim())) return Number(value.trim());
  throw contractError(`${key} 값이 없거나 금액이 아닙니다.`);
}

export function requireBoolean(fields: ResponseFields, key: string): boolean {
  const value = fields[key];
  if (typeof value !== 'boolean') throw contractError(`${key} 값이 없거나 참·거짓이 아닙니다.`);
  return value;
}

/** 목록. 순서를 지키고 빈 목록은 그대로 받는다. */
export function requireListOf<T>(value: unknown, name: string, toItem: (raw: unknown) => T): T[] {
  if (!Array.isArray(value)) throw contractError(`${name} 목록이 없습니다.`);
  return value.map((item) => toItem(item));
}

/** 페이지 목록. 목록이 빠진 응답을 "결과 없음"으로 보여 주지 않도록 던진다. */
export function requirePageOf<T>(page: BackendPage<unknown> | null | undefined, name: string, toItem: (raw: unknown) => T): PageResult<T> {
  if (!Array.isArray(page?.items)) throw contractError(`${name} 목록이 없습니다.`);
  return toPageResult(page, (item) => toItem(item));
}

/** 선택 칸. 값이 있는 칸만 `read`로 확인해 담는다. 결과를 화면 모델에 펼쳐 넣는다. */
export function optionalFields<T, K extends string>(
  fields: ResponseFields,
  read: (fields: ResponseFields, key: string) => T,
  ...keys: readonly K[]
): { [P in K]?: T } {
  const found: { [P in K]?: T } = {};
  for (const key of keys) {
    if (fields[key] != null) found[key] = read(fields, key);
  }
  return found;
}
