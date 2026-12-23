import type { ExistingSaleRow, GradeTableRow, RouteFileStopRow } from '../api/grade-model';

export const GRADE_COLUMNS = ['정류장ID', '정류장코드', '정류장명', '등급'] as const;
export const ROUTE_STOP_COLUMNS = ['node_id', 'ars', 'name', 'x', 'y'] as const;
export const SALE_COLUMNS = ['정류장코드', '정류장명', '지역 구분', '광고종료일'] as const;

/** 파일을 글자로 바꾼다. UTF-8로 읽고, 깨지면 CP949(`euc-kr`)로 다시 읽는다. 맨 앞의 BOM은 뺀다. 빈 파일은 `''`. */
export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('euc-kr').decode(bytes);
  }
}

type Delimiter = ',' | '\t';

/** `delimiter`로 나눈 줄. 쉼표로 나누다가 따옴표 밖에서 탭을 만나면 탭으로 나눈 글자이므로 `null`이다. */
function splitCells(text: string, delimiter: Delimiter): string[][] | null {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  const endCell = () => {
    row.push(cell.trim());
    cell = '';
  };
  // 빈 줄은 버리므로 `\r\n`을 줄바꿈 두 번으로 세어도 결과가 같다.
  const endRow = () => {
    endCell();
    if (row.some((value) => value !== '')) rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else quoted = false;
    } else if (char === '"' && cell.trim() === '') {
      // 칸 가운데의 따옴표는 글자다. 칸을 여는 따옴표만 묶음으로 본다.
      quoted = true;
      cell = '';
    } else if (char === delimiter) endCell();
    else if (char === '\t') return null;
    else if (char === '\n' || char === '\r') endRow();
    else cell += char;
  }
  endRow();
  return rows;
}

/**
 * 글자를 칸으로 나눈다. 따옴표 밖에 탭이 하나라도 있으면 전체를 탭으로, 없으면 쉼표로 나눈다.
 * `"`로 묶인 칸 안의 쉼표·탭·줄바꿈은 글자이고 `""`는 `"` 하나다. `\r\n`, `\n`, `\r`을 모두 줄바꿈으로 본다.
 * 칸의 앞뒤 공백은 뺀다. 모든 칸이 빈 줄은 버린다. 닫히지 않은 따옴표는 끝까지 한 칸이다.
 */
export function parseCells(text: string): string[][] {
  return readCells(text).lines;
}

/** `parseCells`와 같이 나누고, 어느 구분자로 나눴는지도 준다. */
function readCells(text: string): { delimiter: Delimiter; lines: string[][] } {
  const commaLines = splitCells(text, ',');
  if (commaLines) return { delimiter: ',', lines: commaLines };
  return { delimiter: '\t', lines: splitCells(text, '\t') ?? [] };
}

/**
 * 칸 맨 앞의 따옴표가 다음 줄까지 이어져 다른 줄을 삼킨 칸. 삼킨 줄의 구분자가 칸에 들어간다.
 * 탭으로 나눈 자료는 탭이 든 칸, 쉼표로 나눈 자료는 줄바꿈과 쉼표가 함께 든 칸이다. 줄바꿈만 든 칸은 그대로 읽는다(서버가 정리한다).
 */
function swallowsLines(cell: string, delimiter: Delimiter): boolean {
  if (delimiter === '\t') return cell.includes('\t');
  return cell.includes(',') && /[\r\n]/.test(cell);
}

/** 제목 줄을 찾지 못했다. */
export type MissingColumnsFailure = { ok: false; missingColumns: string[] };

/** 칸이 깨진 자료 줄. `lineNo`는 등급표 줄의 `lineNo`와 같이 센 자료 줄 순번이다. */
export interface InvalidLine {
  lineNo: number;
}

/** 따옴표가 다른 줄을 삼킨 줄이 있다. 한 줄이라도 있으면 보낼 줄을 만들지 않는다. */
export type InvalidLinesFailure = { ok: false; invalidLines: InvalidLine[] };

export type ParseFailure = MissingColumnsFailure | InvalidLinesFailure;

export type ParseResult<T> = { ok: true; rows: T[] } | ParseFailure;

const normalizeTitle = (title: string): string => title.replace(/\s+/g, '').toLowerCase();

/**
 * 제목 줄을 찾아 자료 줄을 `columns` 순서의 칸으로 돌려준다. 규칙은 `parseGradeRows`에 적은 것과 같다.
 * 제목 줄을 찾은 뒤 따옴표가 다른 줄을 삼킨 칸(`swallowsLines`)이 있는 줄은 내용과 상관없이 자료 줄로 세고 오류로 돌려준다.
 * 필요하지 않은 칸이 깨졌어도, 필요한 칸이 모두 비었거나 제목과 같아도 그렇다. 삼킨 줄이 조용히 사라지지 않게 한다.
 */
function readRecords(text: string, columns: readonly string[]): ParseResult<string[]> {
  const titles = columns.map(normalizeTitle);
  const { delimiter, lines } = readCells(text);
  const rows: string[][] = [];
  const invalidLines: InvalidLine[] = [];
  let positions: number[] | null = null;
  let missingColumns = [...columns];

  for (const line of lines) {
    if (positions && line.some((cell) => swallowsLines(cell, delimiter))) {
      invalidLines.push({ lineNo: rows.length + invalidLines.length + 1 });
      continue;
    }
    const cells = line.map(normalizeTitle);
    const found = titles.map((title) => cells.indexOf(title));
    const missing = columns.filter((_, i) => found[i] < 0);
    if (missing.length === 0) {
      positions = found;
    } else if (positions) {
      const record = positions.map((position) => line[position] ?? '');
      if (record.some((value) => value !== '')) rows.push(record);
    } else if (missing.length < missingColumns.length) {
      missingColumns = missing;
    }
  }
  if (!positions) return { ok: false, missingColumns };
  if (invalidLines.length > 0) return { ok: false, invalidLines };
  return { ok: true, rows };
}

/**
 * 등급표. 아래 규칙은 세 함수가 같다.
 * - 필요한 제목이 모두 있는 첫 줄이 제목 줄이다. 그 위의 줄은 버린다. 제목은 공백과 대소문자를 무시하고 맞추고, 다른 칸은 무시한다.
 * - 제목 줄이 다시 나오면 자료로 세지 않고, 그 뒤는 새 제목 줄의 칸 순서로 읽는다.
 * - 제목 줄이 없으면 실패다. 가장 많이 맞은 줄에서 빠진 제목을 준다. 하나도 안 맞거나 빈 글자면 전부를 준다. 제목은 위 상수의 글자 그대로다.
 * - 필요한 칸이 모두 빈 줄은 버린다. 칸이 모자란 줄은 `''`로 채운다. 제목만 있으면 `rows`는 `[]`이고 성공이다.
 * - 따옴표가 다른 줄을 삼킨 줄(탭으로 나눈 자료는 칸에 탭, 쉼표로 나눈 자료는 칸에 줄바꿈과 쉼표가 함께 있는 줄)이 있으면 실패다.
 *   `invalidLines`에 모든 그런 줄의 `lineNo`를 주고 `rows`는 만들지 않는다. 제목 줄이 없으면 그 실패가 먼저다.
 * 값은 고치지 않는다(4자리 코드에 0을 채우지 않고, 모르는 등급도 그대로 둔다). `lineNo`는 남은 자료 줄의 순번이고 1부터다.
 */
export function parseGradeRows(text: string): ParseResult<GradeTableRow> {
  const records = readRecords(text, GRADE_COLUMNS);
  if (!records.ok) return records;
  return {
    ok: true,
    rows: records.rows.map(([stopId, arsNo, stopName, grade], i) => ({ lineNo: i + 1, stopId, arsNo, stopName, grade })),
  };
}

/** 노선정류소. 같은 `node_id`는 처음 나온 것만 남긴다. `node_id`가 빈 줄은 합치지 않고 그대로 둔다(서버가 거절한다). `ars`가 비면 `arsNo` 칸을 만들지 않는다. */
export function parseRouteStopRows(text: string): ParseResult<RouteFileStopRow> {
  const records = readRecords(text, ROUTE_STOP_COLUMNS);
  if (!records.ok) return records;
  const seen = new Set<string>();
  const rows: RouteFileStopRow[] = [];
  for (const [stopId, arsNo, stopName, xCrd, yCrd] of records.rows) {
    if (stopId !== '' && seen.has(stopId)) continue;
    seen.add(stopId);
    rows.push({ stopId, ...(arsNo === '' ? {} : { arsNo }), stopName, xCrd, yCrd });
  }
  return { ok: true, rows };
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
  const records = readRecords(text, SALE_COLUMNS);
  if (!records.ok) return records;
  const excluded = new Set(excludedRegions.map((region) => region.trim()));
  const rows: ExistingSaleRow[] = [];
  let excludedCount = 0;
  let noEndDateCount = 0;
  for (const [arsNo, stopName, region, endDate] of records.rows) {
    if (excluded.has(region)) excludedCount += 1;
    else if (endDate === '') noEndDateCount += 1;
    else rows.push({ arsNo, stopName, endDate });
  }
  return { ok: true, rows, noEndDateCount, excludedCount };
}

/** "제외할 지역 구분" 칸의 글자를 목록으로 바꾼다. 쉼표나 줄바꿈으로 나누고, 공백을 빼고, 빈 값과 겹치는 값은 버린다. 비었으면 `[]`. */
export function parseExcludedRegions(input: string): string[] {
  const regions = input.split(/[,\r\n]/).map((region) => region.trim());
  return [...new Set(regions.filter((region) => region !== ''))];
}
