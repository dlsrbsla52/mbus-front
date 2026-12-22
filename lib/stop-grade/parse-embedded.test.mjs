import assert from 'node:assert/strict';
import test from 'node:test';
import { parseGradeRows, parseRouteStopRows, parseSaleRows } from './parse.ts';

// 모두 지어낸 값이다. 실제 정류장·회사·판매 자료를 넣지 않는다.
//
// FIX-3 조건 1(12-22 밤 사용자 결정으로 바뀐 것): 따옴표가 다른 줄을 삼킨 칸만 오류로 돌려주고, 보낼 줄(`rows`)을 만들지 않는다.
// - 탭으로 나눈 자료: 칸 안에 탭이 있으면 오류다(삼킨 줄의 탭이 칸에 들어간다).
// - 쉼표로 나눈 자료: 칸 안에 줄바꿈과 쉼표가 함께 있으면 오류다(삼킨 줄의 쉼표가 칸에 들어간다).
// - 줄바꿈만 든 칸은 오류가 아니다. 그대로 보내고 백엔드가 정리한다.
// 쉼표로 나눈 자료의 따옴표 안에 탭만 든 칸은 읽는 법이 갈려 여기서 보지 않는다.
//
// 실패 모양은 `{ ok: false, invalidLines: [{ lineNo, ... }] }`이다. 다른 칸을 더해도 되고, 여기서는 `lineNo`만 본다.
// `lineNo`는 등급표 줄의 `lineNo`와 같이 센다. 제목 줄 아래 자료 줄을 1부터 세고, 제목 줄 위의 줄,
// 다시 나온 제목 줄, 필요한 칸이 모두 빈 줄은 세지 않는다. 노선정류소에서 겹쳐 빠지는 `node_id` 줄과
// 판매 목록에서 빠지는 줄(제외할 지역 구분, 종료일 없음)도 자료 줄로 센다.
const tsv = (...rows) => rows.map((row) => row.join('\t')).join('\r\n');
const csv = (...rows) => rows.map((row) => row.join(',')).join('\r\n');

const GRADE_HEADER = ['정류장ID', '정류장코드', '정류장명', '등급'];
const ROUTE_HEADER = ['node_id', 'ars', 'name', 'x', 'y'];
const SALE_HEADER = ['정류장코드', '정류장명', '지역 구분', '광고종료일'];

const gradeRow = (lineNo, stopId, arsNo, stopName, grade) => ({ lineNo, stopId, arsNo, stopName, grade });

/** 오류 줄 번호. 보낼 줄은 만들지 않는다. */
const assertInvalidLines = (result, lineNos, label) => {
  assert.equal(result.ok, false, label);
  assert.equal('rows' in result, false, label);
  assert.deepEqual(
    result.invalidLines.map((line) => line.lineNo),
    lineNos,
    label,
  );
};

// ─── 등급표 ──────────────────────────────────────────────────────────────────

test('붙여 넣은 등급표(탭)의 칸 안에 탭이 있으면 그 줄을 오류로 돌려주고 보낼 줄을 만들지 않는다', () => {
  const text = tsv(
    GRADE_HEADER,
    ['900000001', '90001', '테스트 정류장 1', 'SA'],
    ['900000002', '90002', '"테스트\t정류장 2"', 'A'],
    ['900000003', '90003', '테스트 정류장 3', 'B'],
  );
  assertInvalidLines(parseGradeRows(text), [2]);
});

test('쉼표로 나눈 등급표의 칸 안에 줄바꿈과 쉼표가 함께 있으면 그 줄을 오류로 돌려준다', () => {
  for (const newline of ['\n', '\r\n', '\r']) {
    const text = csv(
      GRADE_HEADER,
      ['900000001', '90001', '테스트 정류장 1', 'SA'],
      ['900000002', '90002', `"테스트,${newline}정류장 2"`, 'A'],
      ['900000003', '90003', '테스트 정류장 3', 'B'],
    );
    assertInvalidLines(parseGradeRows(text), [2], JSON.stringify(newline));
  }
});

test('칸 맨 앞의 따옴표가 몇 줄 뒤에서 닫혀 줄을 삼키면 삼킨 줄을 오류로 돌려준다', () => {
  // 붙여넣기: 2번째 줄에서 열린 따옴표가 4번째 줄에서 닫혀 3·4번째 줄이 한 칸에 들어간다.
  const pasted = tsv(
    GRADE_HEADER,
    ['900000001', '90001', '테스트 정류장 1', 'SA'],
    ['900000002', '90002', '"테스트 정류장 2', 'SA'],
    ['900000003', '90003', '테스트 정류장 3', 'A'],
    ['900000004', '90004', '테스트 정류장 4"', 'B'],
    ['900000005', '90005', '테스트 정류장 5', 'A'],
  );
  assertInvalidLines(parseGradeRows(pasted), [2], '붙여넣기');
  // CSV: 1번째 줄에서 열린 따옴표가 3번째 줄에서 닫힌다.
  const file = csv(
    GRADE_HEADER,
    ['900000001', '90001', '"테스트 정류장 1', 'SA'],
    ['900000002', '90002', '테스트 정류장 2', 'A'],
    ['900000003', '90003', '테스트 정류장 3"', 'B'],
  );
  assertInvalidLines(parseGradeRows(file), [1], 'CSV');
});

test('닫히지 않은 따옴표가 끝까지 삼킨 줄도 오류다', () => {
  const pasted = tsv(
    GRADE_HEADER,
    ['900000001', '90001', '테스트 정류장 1', 'SA'],
    ['900000002', '90002', '"테스트 정류장 2', 'SA'],
    ['900000003', '90003', '테스트 정류장 3', 'A'],
  );
  assertInvalidLines(parseGradeRows(pasted), [2], '붙여넣기');
  const file = csv(
    GRADE_HEADER,
    ['900000001', '90001', '테스트 정류장 1', 'SA'],
    ['900000002', '90002', '"테스트 정류장 2', 'SA'],
    ['900000003', '90003', '테스트 정류장 3', 'A'],
  );
  assertInvalidLines(parseGradeRows(file), [2], 'CSV');
});

test('필요하지 않은 칸에서 열린 따옴표가 줄을 삼켜도 그 줄은 오류다', () => {
  const text = tsv(
    [...GRADE_HEADER, '비고'],
    ['900000001', '90001', '테스트 정류장 1', 'SA', '"메모'],
    ['900000002', '90002', '테스트 정류장 2', 'A', '메모"'],
    ['900000003', '90003', '테스트 정류장 3', 'B', ''],
  );
  assertInvalidLines(parseGradeRows(text), [1]);
});

test('오류 줄이 여럿이면 모두 돌려주고 줄 번호는 자료 줄의 lineNo와 같이 센다', () => {
  const text = tsv(
    ['지어낸 등급표입니다'],
    [...GRADE_HEADER, '비고'],
    ['900000001', '90001', '테스트 정류장 1', 'SA', ''],
    ['', '', '', '', '합계 1곳'],
    ['900000002', '90002', '"테스트\t정류장 2"', 'SA', ''],
    [...GRADE_HEADER, '비고'],
    // 줄바꿈만 든 칸은 오류가 아니지만 자료 줄로 센다.
    ['900000003', '90003', '"테스트\n정류장 3"', 'A', ''],
    ['900000004', '90004', '"테스트\t정류장 4"', 'B', ''],
  );
  assertInvalidLines(parseGradeRows(text), [2, 4]);
});

// ─── 노선정류소 ──────────────────────────────────────────────────────────────

test('노선정류소 칸이 탭(붙여넣기)이나 줄바꿈과 쉼표(CSV)를 품으면 그 줄을 오류로 돌려준다', () => {
  const pasted = tsv(
    ROUTE_HEADER,
    ['900000001', '90001', '"테스트\t정류장 1"', '127.1', '37.1'],
    ['900000002', '90002', '테스트 정류장 2', '127.2', '37.2'],
  );
  assertInvalidLines(parseRouteStopRows(pasted), [1], '붙여넣기');
  const file = csv(
    ROUTE_HEADER,
    ['900000001', '90001', '테스트 정류장 1', '127.1', '37.1'],
    ['900000002', '90002', '"테스트,\n정류장 2"', '127.2', '37.2'],
  );
  assertInvalidLines(parseRouteStopRows(file), [2], 'CSV');
});

test('노선정류소에서 따옴표가 줄을 삼키면 오류다', () => {
  const text = tsv(
    ROUTE_HEADER,
    ['900000001', '90001', '"테스트 정류장 1', '127.1', '37.1'],
    ['900000002', '90002', '테스트 정류장 2"', '127.2', '37.2'],
    ['900000003', '90003', '테스트 정류장 3', '127.3', '37.3'],
  );
  assertInvalidLines(parseRouteStopRows(text), [1]);
});

test('노선정류소의 겹쳐서 빠지는 node_id 줄도 줄 번호에 센다', () => {
  const text = csv(
    ROUTE_HEADER,
    ['900000001', '90001', '테스트 정류장 1', '127.1', '37.1'],
    ['900000001', '90001', '테스트 정류장 1', '127.1', '37.1'],
    ['900000002', '90002', '"테스트,\n정류장 2"', '127.2', '37.2'],
  );
  assertInvalidLines(parseRouteStopRows(text), [3]);
});

// ─── 판매 목록 ───────────────────────────────────────────────────────────────

test('판매 목록 칸이 탭(붙여넣기)이나 줄바꿈과 쉼표(CSV)를 품으면 그 줄을 오류로 돌려준다', () => {
  const pasted = tsv(
    SALE_HEADER,
    ['90001', '테스트 정류장 1', '가상구역', '2030-06-15'],
    ['90002', '테스트 정류장 2', '"가상\t구역"', '2030-06-15'],
  );
  assertInvalidLines(parseSaleRows(pasted, []), [2], '붙여넣기');
  const file = csv(
    SALE_HEADER,
    ['90001', '"테스트,\n정류장 1"', '가상구역', '2030-06-15'],
    ['90002', '테스트 정류장 2', '가상구역', '2030-06-15'],
  );
  assertInvalidLines(parseSaleRows(file, []), [1], 'CSV');
});

test('판매 목록에서 따옴표가 줄을 삼키면 오류다', () => {
  const text = tsv(
    SALE_HEADER,
    ['90001', '"테스트 정류장 1', '가상구역', '2030-06-15'],
    ['90002', '테스트 정류장 2', '가상구역', '2030-06-15'],
    ['90003', '테스트 정류장 3"', '가상구역', '2030-06-15'],
    ['90004', '테스트 정류장 4', '가상구역', '2030-06-15'],
  );
  assertInvalidLines(parseSaleRows(text, []), [1]);
});

test('판매 목록의 줄 번호는 안내 문구를 빼고 제외·종료일 없는 줄까지 센다', () => {
  const text = tsv(
    ['지어낸 판매 목록입니다'],
    SALE_HEADER,
    ['90001', '테스트 정류장 1', '제외구역', '2030-06-15'],
    ['90002', '테스트 정류장 2', '가상구역', ''],
    ['90003', '테스트 정류장 3', '가상구역', '2030-06-15'],
    ['90004', '"테스트\t정류장 4"', '가상구역', '2030-06-15'],
  );
  assertInvalidLines(parseSaleRows(text, ['제외구역']), [4]);
});

test('판매 목록에서 빠질 줄(제외할 지역 구분, 종료일 없음)이어도 칸이 깨졌으면 오류다', () => {
  const text = csv(
    SALE_HEADER,
    ['90001', '"테스트,\n정류장 1"', '제외구역', '2030-06-15'],
    ['90002', '"테스트,\n정류장 2"', '가상구역', ''],
    ['90003', '테스트 정류장 3', '가상구역', '2030-06-15'],
  );
  assertInvalidLines(parseSaleRows(text, ['제외구역']), [1, 2]);
});

// ─── 지금 동작을 지키는 것 ───────────────────────────────────────────────────

test('줄바꿈만 든 칸은 오류가 아니고 지금처럼 그대로 읽는다(등급표)', () => {
  for (const newline of ['\n', '\r\n']) {
    const rows = [GRADE_HEADER, ['900000001', '90001', `"테스트${newline}정류장 1"`, 'SA'], ['900000002', '90002', '테스트 정류장 2', 'A']];
    const expected = {
      ok: true,
      rows: [gradeRow(1, '900000001', '90001', `테스트${newline}정류장 1`, 'SA'), gradeRow(2, '900000002', '90002', '테스트 정류장 2', 'A')],
    };
    assert.deepEqual(parseGradeRows(csv(...rows)), expected, `CSV ${JSON.stringify(newline)}`);
    assert.deepEqual(parseGradeRows(tsv(...rows)), expected, `붙여넣기 ${JSON.stringify(newline)}`);
  }
});

test('줄바꿈만 든 칸은 오류가 아니고 지금처럼 그대로 읽는다(노선정류소, 판매 목록)', () => {
  assert.deepEqual(parseRouteStopRows(csv(ROUTE_HEADER, ['900000001', '90001', '"테스트\n정류장 1"', '127.1', '37.1'])), {
    ok: true,
    rows: [{ stopId: '900000001', arsNo: '90001', stopName: '테스트\n정류장 1', xCrd: '127.1', yCrd: '37.1' }],
  });
  assert.deepEqual(parseSaleRows(tsv(SALE_HEADER, ['90001', '"테스트\n정류장 1"', '가상구역', '2030-06-15']), []), {
    ok: true,
    rows: [{ arsNo: '90001', stopName: '테스트\n정류장 1', endDate: '2030-06-15' }],
    noEndDateCount: 0,
    excludedCount: 0,
  });
});

test('따옴표로 감싸 안에 구분자만 든 칸은 지금처럼 한 칸으로 읽는다(등급표)', () => {
  const text = csv(
    GRADE_HEADER,
    ['900000001', '90001', '"테스트, 정류장 1"', 'SA'],
    ['900000002', '90002', '"테스트 ""2"", 정류장"', 'A'],
    ['900000003', '90003', '테스트 정류장 3', 'B'],
  );
  assert.deepEqual(parseGradeRows(text), {
    ok: true,
    rows: [
      gradeRow(1, '900000001', '90001', '테스트, 정류장 1', 'SA'),
      gradeRow(2, '900000002', '90002', '테스트 "2", 정류장', 'A'),
      gradeRow(3, '900000003', '90003', '테스트 정류장 3', 'B'),
    ],
  });
});

test('붙여 넣은 글자(탭)에서 따옴표로 감싼 칸도 지금처럼 읽는다(등급표)', () => {
  const text = tsv(GRADE_HEADER, ['900000001', '90001', '"테스트, 정류장 1"', 'SA'], ['900000002', '90002', '테스트 정류장 2', 'A']);
  assert.deepEqual(parseGradeRows(text), {
    ok: true,
    rows: [gradeRow(1, '900000001', '90001', '테스트, 정류장 1', 'SA'), gradeRow(2, '900000002', '90002', '테스트 정류장 2', 'A')],
  });
});

test('따옴표로 감싸 안에 구분자만 든 칸은 지금처럼 한 칸으로 읽는다(노선정류소)', () => {
  const text = csv(ROUTE_HEADER, ['900000001', '90001', '"테스트, 정류장 1"', '127.1', '37.1']);
  assert.deepEqual(parseRouteStopRows(text), {
    ok: true,
    rows: [{ stopId: '900000001', arsNo: '90001', stopName: '테스트, 정류장 1', xCrd: '127.1', yCrd: '37.1' }],
  });
});

test('따옴표로 감싸 안에 구분자만 든 칸은 지금처럼 한 칸으로 읽는다(판매 목록)', () => {
  const text = csv(
    SALE_HEADER,
    ['90001', '"테스트, 정류장 1"', '"가상, 구역"', '2030-06-15'],
    ['90002', '테스트 정류장 2', '제외구역', '2030-06-15'],
  );
  assert.deepEqual(parseSaleRows(text, ['제외구역']), {
    ok: true,
    rows: [{ arsNo: '90001', stopName: '테스트, 정류장 1', endDate: '2030-06-15' }],
    noEndDateCount: 0,
    excludedCount: 1,
  });
});
