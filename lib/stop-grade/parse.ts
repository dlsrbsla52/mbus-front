import type { ExistingSaleRow, GradeTableRow, RouteFileStopRow } from '../api/grade-model';
import { notImplemented } from '../not-implemented';

export const GRADE_COLUMNS = ['정류장ID', '정류장코드', '정류장명', '등급'] as const;
export const ROUTE_STOP_COLUMNS = ['node_id', 'ars', 'name', 'x', 'y'] as const;
export const SALE_COLUMNS = ['정류장코드', '정류장명', '지역 구분', '광고종료일'] as const;

/** 파일을 글자로 바꾼다. UTF-8로 읽고, 깨지면 CP949(`euc-kr`)로 다시 읽는다. 맨 앞의 BOM은 뺀다. 빈 파일은 `''`. */
export function decodeText(bytes: Uint8Array): string {
  return notImplemented(bytes);
}

/**
 * 글자를 칸으로 나눈다. 따옴표 밖에 탭이 하나라도 있으면 전체를 탭으로, 없으면 쉼표로 나눈다.
 * `"`로 묶인 칸 안의 쉼표·탭·줄바꿈은 글자이고 `""`는 `"` 하나다. `\r\n`, `\n`, `\r`을 모두 줄바꿈으로 본다.
 * 칸의 앞뒤 공백은 뺀다. 모든 칸이 빈 줄은 버린다. 닫히지 않은 따옴표는 끝까지 한 칸이다.
 */
export function parseCells(text: string): string[][] {
  return notImplemented(text);
}

export type ParseFailure = { ok: false; missingColumns: string[] };

export type ParseResult<T> = { ok: true; rows: T[] } | ParseFailure;

/**
 * 등급표. 아래 규칙은 세 함수가 같다.
 * - 필요한 제목이 모두 있는 첫 줄이 제목 줄이다. 그 위의 줄은 버린다. 제목은 공백과 대소문자를 무시하고 맞추고, 다른 칸은 무시한다.
 * - 제목 줄이 다시 나오면 자료로 세지 않고, 그 뒤는 새 제목 줄의 칸 순서로 읽는다.
 * - 제목 줄이 없으면 실패다. 가장 많이 맞은 줄에서 빠진 제목을 준다. 하나도 안 맞거나 빈 글자면 전부를 준다. 제목은 위 상수의 글자 그대로다.
 * - 필요한 칸이 모두 빈 줄은 버린다. 칸이 모자란 줄은 `''`로 채운다. 제목만 있으면 `rows`는 `[]`이고 성공이다.
 * 값은 고치지 않는다(4자리 코드에 0을 채우지 않고, 모르는 등급도 그대로 둔다). `lineNo`는 남은 자료 줄의 순번이고 1부터다.
 */
export function parseGradeRows(text: string): ParseResult<GradeTableRow> {
  return notImplemented(text);
}

/** 노선정류소. 같은 `node_id`는 처음 나온 것만 남긴다. `node_id`가 빈 줄은 합치지 않고 그대로 둔다(서버가 거절한다). `ars`가 비면 `arsNo` 칸을 만들지 않는다. */
export function parseRouteStopRows(text: string): ParseResult<RouteFileStopRow> {
  return notImplemented(text);
}

export type SaleParseResult =
  | { ok: true; rows: ExistingSaleRow[]; noEndDateCount: number; excludedCount: number }
  | ParseFailure;

/**
 * 판매 목록. `지역 구분`이 `excludedRegions` 가운데 하나와 같으면 빼고 `excludedCount`에, 남은 줄 가운데 종료일이 비었으면 빼고 `noEndDateCount`에 센다.
 * 한 줄은 한 번만 센다(지역 구분이 먼저). 비교는 앞뒤 공백을 뺀 뒤 완전히 같은 것만이다. `excludedRegions`가 비면 지역 구분으로는 빼지 않는다.
 * 종료일 글자는 그대로 보낸다. `confirmed` 칸은 만들지 않는다.
 */
export function parseSaleRows(text: string, excludedRegions: readonly string[]): SaleParseResult {
  return notImplemented(text, excludedRegions);
}

/** "제외할 지역 구분" 칸의 글자를 목록으로 바꾼다. 쉼표나 줄바꿈으로 나누고, 공백을 빼고, 빈 값과 겹치는 값은 버린다. 비었으면 `[]`. */
export function parseExcludedRegions(input: string): string[] {
  return notImplemented(input);
}
