import assert from 'node:assert/strict';
import test from 'node:test';
import { parseGradeRows, parseSaleRows } from './parse.ts';

// 모두 지어낸 값이다. 실제 정류장·회사·판매 자료를 넣지 않는다.
//
// FIX-3 조건 1에서 `parse-embedded.test.mjs`가 보지 않는 경우. 12-22 코디네이터 지시와 구현에서 정한 것이다.
// - 쉼표로 나눈 자료의 칸에 탭만 든 것, 붙여 넣은 자료(탭)의 칸에 줄바꿈과 쉼표가 함께 든 것은 오류가 아니다.
// - 제목 줄을 찾은 뒤 칸이 깨진 줄은 필요한 칸이 모두 비었어도 자료 줄로 세고 오류로 돌려준다.
// - 제목 줄 위의 줄은 보지 않고, 제목 줄이 없으면 빠진 제목을 알려 주는 실패가 먼저다.
const tsv = (...rows) => rows.map((row) => row.join('\t')).join('\r\n');
const csv = (...rows) => rows.map((row) => row.join(',')).join('\r\n');

const GRADE_HEADER = ['정류장ID', '정류장코드', '정류장명', '등급'];
const SALE_HEADER = ['정류장코드', '정류장명', '지역 구분', '광고종료일'];

const gradeRow = (lineNo, stopId, arsNo, stopName, grade) => ({ lineNo, stopId, arsNo, stopName, grade });

test('쉼표로 나눈 자료의 따옴표 안에 탭만 든 칸은 오류가 아니고 그대로 읽는다', () => {
  const text = csv(GRADE_HEADER, ['900000001', '90001', '"테스트\t정류장 1"', 'SA'], ['900000002', '90002', '테스트 정류장 2', 'A']);
  assert.deepEqual(parseGradeRows(text), {
    ok: true,
    rows: [gradeRow(1, '900000001', '90001', '테스트\t정류장 1', 'SA'), gradeRow(2, '900000002', '90002', '테스트 정류장 2', 'A')],
  });
});

test('붙여 넣은 자료(탭)의 칸에 줄바꿈과 쉼표가 함께 들어도 오류가 아니고 그대로 읽는다', () => {
  const text = tsv(SALE_HEADER, ['90001', '"테스트,\n정류장 1"', '가상구역', '2030-06-15']);
  assert.deepEqual(parseSaleRows(text, []), {
    ok: true,
    rows: [{ arsNo: '90001', stopName: '테스트,\n정류장 1', endDate: '2030-06-15' }],
    noEndDateCount: 0,
    excludedCount: 0,
  });
});

test('필요한 칸이 모두 빈 줄이라도 칸이 깨졌으면 자료 줄로 세고 오류로 돌려준다', () => {
  // 합계 줄의 비고 칸에서 열린 따옴표가 다음 줄을 삼킨다. 삼킨 줄이 조용히 사라지지 않게 한다.
  const text = tsv(
    [...GRADE_HEADER, '비고'],
    ['900000001', '90001', '테스트 정류장 1', 'SA', ''],
    ['', '', '', '', '"합계'],
    ['900000002', '90002', '테스트 정류장 2', 'A', '메모"'],
    ['900000003', '90003', '"테스트\t정류장 3"', 'B', ''],
  );
  const result = parseGradeRows(text);
  assert.equal(result.ok, false);
  assert.deepEqual(
    result.invalidLines.map((line) => line.lineNo),
    [2, 3],
  );
});

test('제목 줄 위의 줄은 칸이 깨졌는지 보지 않는다', () => {
  const text = csv(['"지어낸 안내,\n문구"'], GRADE_HEADER, ['900000001', '90001', '테스트 정류장 1', 'SA']);
  assert.deepEqual(parseGradeRows(text), { ok: true, rows: [gradeRow(1, '900000001', '90001', '테스트 정류장 1', 'SA')] });
});

test('제목 줄이 없으면 칸이 깨진 줄이 있어도 빠진 제목을 알려 준다', () => {
  const result = parseGradeRows(tsv(['정류장ID', '정류장명'], ['900000001', '"테스트\t정류장 1"']));
  assert.equal(result.ok, false);
  assert.deepEqual([...result.missingColumns].sort(), ['등급', '정류장코드'].sort());
  assert.equal('invalidLines' in result, false);
});
