import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GRADE_COLUMNS,
  ROUTE_STOP_COLUMNS,
  SALE_COLUMNS,
  decodeText,
  parseCells,
  parseExcludedRegions,
  parseGradeRows,
  parseRouteStopRows,
  parseSaleRows,
} from './parse.ts';

// 모두 지어낸 값이다. 실제 정류장·회사·판매 자료를 넣지 않는다.
const tsv = (...rows) => rows.map((row) => row.join('\t')).join('\r\n');
const csv = (...rows) => rows.map((row) => row.join(',')).join('\r\n');
const utf8 = (text) => new Uint8Array(Buffer.from(text, 'utf8'));
const hex = (text) => new Uint8Array(Buffer.from(text, 'hex'));
const BOM = [0xef, 0xbb, 0xbf];

const GRADE_HEADER = ['정류장ID', '정류장코드', '정류장명', '등급'];
const ROUTE_HEADER = ['node_id', 'ars', 'name', 'x', 'y'];
const SALE_HEADER = ['정류장코드', '정류장명', '지역 구분', '광고종료일'];

const gradeRow = (lineNo, stopId, arsNo, stopName, grade) => ({ lineNo, stopId, arsNo, stopName, grade });

/** 빠진 제목. 순서는 정하지 않았으므로 정렬해서 비교한다. */
const assertMissing = (result, columns, label) => {
  assert.equal(result.ok, false, label);
  assert.deepEqual([...result.missingColumns].sort(), [...columns].sort(), label);
};

// ─── 파일을 글자로 ───────────────────────────────────────────────────────────

test('UTF-8 파일을 읽는다', () => {
  assert.equal(decodeText(utf8('정류장명,등급\r\n테스트 정류장 1,SA')), '정류장명,등급\r\n테스트 정류장 1,SA');
  assert.equal(decodeText(utf8('abc,1')), 'abc,1');
});

test('맨 앞의 BOM은 뺀다', () => {
  assert.equal(decodeText(new Uint8Array([...BOM, ...utf8('정류장ID')])), '정류장ID');
  assert.equal(decodeText(new Uint8Array(BOM)), '');
});

test('빈 파일은 빈 글자다', () => {
  assert.equal(decodeText(new Uint8Array(0)), '');
});

test('UTF-8로 읽으면 깨지는 파일은 CP949로 읽는다', () => {
  // '가나다,테스트'
  assert.equal(decodeText(hex('b0a1b3aab4d92cc5d7bdbac6ae')), '가나다,테스트');
  assert.equal(decodeText(hex('c5d7bdbac6ae0d0a312c32')), '테스트\r\n1,2');
});

test('큰 버퍼의 일부만 가리키는 배열은 그 부분만 읽는다', () => {
  const buffer = new Uint8Array([...utf8('앞'), ...utf8('가운데'), ...utf8('뒤')]);
  assert.equal(decodeText(buffer.subarray(3, 12)), '가운데');
  const cp949 = hex('b0a1b3aab4d9');
  assert.equal(decodeText(cp949.subarray(2, 4)), '나');
});

test('CP949로 저장한 등급표 파일도 그대로 읽힌다', () => {
  // '정류장ID,정류장코드,정류장명,등급' / '900000001,9001,테스트정류장,SA'
  const bytes = hex(
    'c1a4b7f9c0e549442cc1a4b7f9c0e5c4dab5e52cc1a4b7f9c0e5b8ed2cb5eeb1de0d0a' +
      '3930303030303030312c393030312cc5d7bdbac6aec1a4b7f9c0e52c53410d0a',
  );
  assert.deepEqual(parseGradeRows(decodeText(bytes)), {
    ok: true,
    rows: [gradeRow(1, '900000001', '9001', '테스트정류장', 'SA')],
  });
});

// ─── 글자를 칸으로 ───────────────────────────────────────────────────────────

test('탭이 있으면 탭으로, 없으면 쉼표로 나눈다', () => {
  assert.deepEqual(parseCells('a\tb\nc\td'), [['a', 'b'], ['c', 'd']]);
  assert.deepEqual(parseCells('a,b\nc,d'), [['a', 'b'], ['c', 'd']]);
});

test('탭이 한 곳이라도 있으면 전체에서 쉼표는 글자다', () => {
  assert.deepEqual(parseCells('a,b\tc\nd,e\tf'), [['a,b', 'c'], ['d,e', 'f']]);
  assert.deepEqual(parseCells('안내, 문구\na\tb'), [['안내, 문구'], ['a', 'b']]);
});

test('따옴표 안에만 탭이 있으면 쉼표로 나눈다', () => {
  assert.deepEqual(parseCells('"a\tb",c\nd,e'), [['a\tb', 'c'], ['d', 'e']]);
});

test('따옴표로 묶인 칸 안의 쉼표·탭·줄바꿈은 글자다', () => {
  assert.deepEqual(parseCells('"a,b",c'), [['a,b', 'c']]);
  assert.deepEqual(parseCells('"a\tb"\tc'), [['a\tb', 'c']]);
  assert.deepEqual(parseCells('"a\nb",c\nd,e'), [['a\nb', 'c'], ['d', 'e']]);
  // 칸 안의 줄바꿈이 \r\n이어도 줄이 나뉘지 않는다.
  assert.deepEqual(parseCells('"a\r\nb",c\r\nd,e').map((row) => row.length), [2, 2]);
});

test('따옴표 안의 따옴표 두 개는 따옴표 하나다', () => {
  assert.deepEqual(parseCells('"테스트 ""가"" 정류장",b'), [['테스트 "가" 정류장', 'b']]);
  assert.deepEqual(parseCells('"""a""",b'), [['"a"', 'b']]);
  assert.deepEqual(parseCells('"",b'), [['', 'b']]);
});

test('\\r\\n, \\n, \\r을 모두 줄바꿈으로 본다', () => {
  assert.deepEqual(parseCells('a,b\r\nc,d\ne,f\rg,h'), [['a', 'b'], ['c', 'd'], ['e', 'f'], ['g', 'h']]);
  assert.deepEqual(parseCells('a\tb\r\nc\td\r\n'), [['a', 'b'], ['c', 'd']]);
});

test('칸의 앞뒤 공백은 빼고 가운데 공백은 둔다', () => {
  assert.deepEqual(parseCells(' 테스트 정류장 1 , b \n c,  d'), [['테스트 정류장 1', 'b'], ['c', 'd']]);
});

test('빈 칸은 자리를 지킨다', () => {
  assert.deepEqual(parseCells('a,,c\nd,e,'), [['a', '', 'c'], ['d', 'e', '']]);
  // 줄 앞뒤의 탭도 빈 칸이다.
  assert.deepEqual(parseCells('\t\tc\na\t\t'), [['', '', 'c'], ['a', '', '']]);
});

test('모든 칸이 빈 줄은 버린다', () => {
  assert.deepEqual(parseCells('a,b\n\n,\n  ,  \n"",""\nc,d\n\n'), [['a', 'b'], ['c', 'd']]);
  assert.deepEqual(parseCells(''), []);
  assert.deepEqual(parseCells('\r\n\r\n'), []);
});

test('닫히지 않은 따옴표는 끝까지 한 칸이다', () => {
  assert.deepEqual(parseCells('a,"b,c\nd,e'), [['a', 'b,c\nd,e']]);
});

// ─── 등급표 ──────────────────────────────────────────────────────────────────

test('제목 상수는 자료의 제목 글자 그대로다', () => {
  assert.deepEqual([...GRADE_COLUMNS], GRADE_HEADER);
  assert.deepEqual([...ROUTE_STOP_COLUMNS], ROUTE_HEADER);
  assert.deepEqual([...SALE_COLUMNS], SALE_HEADER);
});

test('붙여넣은 등급표(탭)와 CSV를 똑같이 읽는다', () => {
  const rows = [
    GRADE_HEADER,
    ['900000001', '90001', '테스트 정류장 1', 'SSA'],
    ['900000002', '90002', '테스트 정류장 2', 'B'],
  ];
  const expected = {
    ok: true,
    rows: [
      gradeRow(1, '900000001', '90001', '테스트 정류장 1', 'SSA'),
      gradeRow(2, '900000002', '90002', '테스트 정류장 2', 'B'),
    ],
  };
  assert.deepEqual(parseGradeRows(tsv(...rows)), expected);
  assert.deepEqual(parseGradeRows(csv(...rows)), expected);
});

test('정류장 이름에 쉼표·따옴표·줄바꿈이 있어도 한 칸으로 읽는다', () => {
  const text = csv(
    GRADE_HEADER,
    ['900000001', '90001', '"테스트, 정류장"', 'A'],
    ['900000002', '90002', '"테스트\n정류장"', 'A'],
    ['900000003', '90003', '"테스트 ""3"""', 'A'],
  );
  assert.deepEqual(parseGradeRows(text).rows, [
    gradeRow(1, '900000001', '90001', '테스트, 정류장', 'A'),
    gradeRow(2, '900000002', '90002', '테스트\n정류장', 'A'),
    gradeRow(3, '900000003', '90003', '테스트 "3"', 'A'),
  ]);
});

test('칸 순서가 달라도 제목으로 찾고 다른 칸은 무시한다', () => {
  const text = tsv(
    ['순번', '등급', '정류장명', '비고', '정류장ID', '정류장코드'],
    ['17', 'SA', '테스트 정류장 1', '메모', '900000001', '90001'],
  );
  assert.deepEqual(parseGradeRows(text).rows, [gradeRow(1, '900000001', '90001', '테스트 정류장 1', 'SA')]);
});

test('제목은 공백과 대소문자를 무시하고 맞춘다', () => {
  const text = tsv(['정류장 id', ' 정류장 코드', '정류장명 ', '등 급'], ['900000001', '90001', '테스트 정류장 1', 'SA']);
  assert.deepEqual(parseGradeRows(text), { ok: true, rows: [gradeRow(1, '900000001', '90001', '테스트 정류장 1', 'SA')] });
});

test('제목 줄 위의 안내 문구는 버리고 줄 번호는 자료 첫 줄부터 1이다', () => {
  const text = tsv(
    ['지어낸 등급표입니다'],
    ['등급', '설명'],
    [''],
    GRADE_HEADER,
    ['900000001', '90001', '테스트 정류장 1', 'SA'],
  );
  assert.deepEqual(parseGradeRows(text), { ok: true, rows: [gradeRow(1, '900000001', '90001', '테스트 정류장 1', 'SA')] });
});

test('제목 줄이 중간에 또 나오면 자료로 세지 않고 줄 번호를 잇는다', () => {
  const text = tsv(
    GRADE_HEADER,
    ['900000001', '90001', '테스트 정류장 1', 'SSA'],
    GRADE_HEADER,
    ['900000002', '90002', '테스트 정류장 2', 'SA'],
    ['정류장 ID', '정류장 코드', '정류장명', '등급'],
    ['900000003', '90003', '테스트 정류장 3', 'A'],
  );
  assert.deepEqual(parseGradeRows(text).rows, [
    gradeRow(1, '900000001', '90001', '테스트 정류장 1', 'SSA'),
    gradeRow(2, '900000002', '90002', '테스트 정류장 2', 'SA'),
    gradeRow(3, '900000003', '90003', '테스트 정류장 3', 'A'),
  ]);
});

test('다시 나온 제목 줄의 칸 순서가 다르면 그 뒤는 새 순서로 읽는다', () => {
  const text = tsv(
    GRADE_HEADER,
    ['900000001', '90001', '테스트 정류장 1', 'SSA'],
    ['등급', '비고', '정류장명', '정류장코드', '정류장ID'],
    ['SA', '메모', '테스트 정류장 2', '90002', '900000002'],
  );
  assert.deepEqual(parseGradeRows(text).rows, [
    gradeRow(1, '900000001', '90001', '테스트 정류장 1', 'SSA'),
    gradeRow(2, '900000002', '90002', '테스트 정류장 2', 'SA'),
  ]);
});

test('4자리 코드와 잘못된 값도 고치지 않고 그대로 보낸다', () => {
  const text = tsv(
    GRADE_HEADER,
    ['900000001', '9001', '테스트 정류장 1', 'SA'],
    ['12', '09002', '테스트 정류장 2', 'ZZ'],
    ['900000003', 'abc', '테스트 정류장 3', 'ssa'],
  );
  assert.deepEqual(parseGradeRows(text).rows, [
    gradeRow(1, '900000001', '9001', '테스트 정류장 1', 'SA'),
    gradeRow(2, '12', '09002', '테스트 정류장 2', 'ZZ'),
    gradeRow(3, '900000003', 'abc', '테스트 정류장 3', 'ssa'),
  ]);
});

test('등급표에서 정류장 ID가 겹쳐도 합치지 않는다(서버가 겹침을 알려 준다)', () => {
  const row = ['900000001', '90001', '테스트 정류장 1', 'SA'];
  assert.deepEqual(parseGradeRows(tsv(GRADE_HEADER, row, row)).rows.map(({ lineNo, stopId }) => [lineNo, stopId]), [
    [1, '900000001'],
    [2, '900000001'],
  ]);
});

test('필요한 칸이 모두 빈 줄은 줄 번호를 쓰지 않는다', () => {
  const text = tsv(
    [...GRADE_HEADER, '비고'],
    ['900000001', '90001', '테스트 정류장 1', 'SA', ''],
    ['', '', '', '', ''],
    ['', '', '', '', '합계 2곳'],
    ['900000002', '90002', '테스트 정류장 2', 'SA', ''],
  );
  assert.deepEqual(parseGradeRows(text).rows.map(({ lineNo, stopId }) => [lineNo, stopId]), [
    [1, '900000001'],
    [2, '900000002'],
  ]);
});

test('칸이 모자란 줄은 빈 글자로 채운다', () => {
  assert.deepEqual(parseGradeRows(tsv(GRADE_HEADER, ['900000001', '90001'], ['900000002'])).rows, [
    gradeRow(1, '900000001', '90001', '', ''),
    gradeRow(2, '900000002', '', '', ''),
  ]);
});

test('제목만 있으면 빈 목록이고 실패가 아니다', () => {
  assert.deepEqual(parseGradeRows(tsv(GRADE_HEADER)), { ok: true, rows: [] });
});

test('제목이 빠졌으면 어느 칸이 없는지 상수의 글자로 알려 준다', () => {
  for (const missing of GRADE_HEADER) {
    const header = GRADE_HEADER.filter((name) => name !== missing);
    assertMissing(parseGradeRows(tsv(header, ['값1', '값2', '값3'])), [missing], missing);
  }
  assertMissing(parseGradeRows(csv(['정류장 id', '정류장명'], ['900000001', '테스트 정류장 1'])), ['정류장코드', '등급']);
});

test('이름이 비슷한 제목은 같은 칸으로 보지 않는다', () => {
  const header = ['정류장ID', '정류장코드', '정류장명', '판매등급'];
  assertMissing(parseGradeRows(tsv(header, ['900000001', '90001', '테스트 정류장 1', 'SA'])), ['등급']);
});

test('제목 줄이 없으면 가장 많이 맞은 줄에서 빠진 칸을 알려 준다', () => {
  const text = tsv(
    ['등급', '설명'],
    ['정류장ID', '정류장코드', '정류장명', '비고'],
    ['정류장명'],
    ['900000001', '90001', '테스트 정류장 1', 'SA'],
  );
  assertMissing(parseGradeRows(text), ['등급']);
});

test('맞는 제목이 하나도 없거나 빈 글자면 모든 칸이 없다고 알려 준다', () => {
  assertMissing(parseGradeRows(tsv(['가', '나'], ['1', '2'])), GRADE_HEADER);
  assertMissing(parseGradeRows(''), GRADE_HEADER);
  assertMissing(parseGradeRows('\r\n\r\n'), GRADE_HEADER);
});

test('2,500줄을 읽으면 제목 줄이 끼어 있어도 줄 번호가 1부터 2,500까지 이어진다', () => {
  const data = Array.from({ length: 2500 }, (_, i) => [String(900000001 + i), String(10000 + i), `테스트 정류장 ${i + 1}`, 'B']);
  const { rows } = parseGradeRows(tsv(GRADE_HEADER, ...data.slice(0, 1000), GRADE_HEADER, ...data.slice(1000)));
  assert.equal(rows.length, 2500);
  assert.equal(rows.every((row, i) => row.lineNo === i + 1 && row.stopId === String(900000001 + i)), true);
});

// ─── 노선정류소 ──────────────────────────────────────────────────────────────

test('노선정류소를 정류장 ID·코드·이름·좌표로 읽는다', () => {
  const text = csv(
    ['route_id', 'NODE_ID', 'ars', 'name', 'X', 'Y'],
    ['1', '900000001', '9001', '테스트 정류장 1', '127.1000', '37.5000'],
  );
  assert.deepEqual(parseRouteStopRows(text), {
    ok: true,
    rows: [{ stopId: '900000001', arsNo: '9001', stopName: '테스트 정류장 1', xCrd: '127.1000', yCrd: '37.5000' }],
  });
});

test('같은 정류장 ID는 처음 나온 것만 남긴다', () => {
  const text = tsv(
    ROUTE_HEADER,
    ['900000001', '90001', '테스트 정류장 1', '127.1', '37.1'],
    ['900000002', '90002', '테스트 정류장 2', '127.2', '37.2'],
    ['900000001', '90009', '다른 이름', '127.9', '37.9'],
    ROUTE_HEADER,
    ['900000002', '90002', '테스트 정류장 2', '127.2', '37.2'],
    ['900000003', '90003', '테스트 정류장 3', '127.3', '37.3'],
  );
  assert.deepEqual(parseRouteStopRows(text).rows, [
    { stopId: '900000001', arsNo: '90001', stopName: '테스트 정류장 1', xCrd: '127.1', yCrd: '37.1' },
    { stopId: '900000002', arsNo: '90002', stopName: '테스트 정류장 2', xCrd: '127.2', yCrd: '37.2' },
    { stopId: '900000003', arsNo: '90003', stopName: '테스트 정류장 3', xCrd: '127.3', yCrd: '37.3' },
  ]);
});

test('정류장 ID가 빈 줄은 합치지 않고 모두 남긴다', () => {
  const text = tsv(
    ROUTE_HEADER,
    ['', '90001', '테스트 정류장 1', '127.1', '37.1'],
    ['', '90002', '테스트 정류장 2', '127.2', '37.2'],
  );
  assert.deepEqual(parseRouteStopRows(text).rows.map(({ stopId, stopName }) => [stopId, stopName]), [
    ['', '테스트 정류장 1'],
    ['', '테스트 정류장 2'],
  ]);
});

test('정류장 코드가 비면 코드 칸을 만들지 않는다', () => {
  assert.deepEqual(parseRouteStopRows(tsv(ROUTE_HEADER, ['900000001', '', '테스트 정류장 1', '127.1', '37.1'])).rows, [
    { stopId: '900000001', stopName: '테스트 정류장 1', xCrd: '127.1', yCrd: '37.1' },
  ]);
});

test('노선정류소에 빠진 칸이 있으면 어느 칸인지 알려 준다', () => {
  assertMissing(parseRouteStopRows(csv(['node_id', 'name', 'x', 'y'], ['900000001', '테스트 정류장 1', '127.1', '37.1'])), ['ars']);
  assertMissing(parseRouteStopRows(csv(['node_id', 'ars', 'name'], ['900000001', '90001', '테스트 정류장 1'])), ['x', 'y']);
  assertMissing(parseRouteStopRows(tsv(GRADE_HEADER, ['900000001', '90001', '테스트 정류장 1', 'SA'])), ROUTE_HEADER);
});

// ─── 판매 목록 ───────────────────────────────────────────────────────────────

test('판매 목록은 제목 줄 위의 안내 문구를 건너뛰고 코드·이름·종료일을 읽는다', () => {
  const text = tsv(
    ['지어낸 판매 목록입니다. 종료일이 지나면 지웁니다'],
    ['지역 구분', '가상구역 설명'],
    ['번호', '정류장코드', '정류장명', '지역구분', '광고종료일'],
    ['1', '9001', '테스트 정류장 1', '가상구역', '2030-06-15'],
    ['2', '90002', '테스트 정류장 2', '', '2030.06.15'],
    ['3', '90003', '테스트 정류장 3', '가상구역', '30.06.15'],
    ['4', '90004', '테스트 정류장 4', '가상구역', '미정'],
  );
  assert.deepEqual(parseSaleRows(text, []), {
    ok: true,
    rows: [
      { arsNo: '9001', stopName: '테스트 정류장 1', endDate: '2030-06-15' },
      { arsNo: '90002', stopName: '테스트 정류장 2', endDate: '2030.06.15' },
      { arsNo: '90003', stopName: '테스트 정류장 3', endDate: '30.06.15' },
      { arsNo: '90004', stopName: '테스트 정류장 4', endDate: '미정' },
    ],
    noEndDateCount: 0,
    excludedCount: 0,
  });
});

test('제외할 지역 구분과 종료일 없는 줄을 빼고 뺀 줄 수를 따로 센다', () => {
  const text = tsv(
    SALE_HEADER,
    ['90001', '테스트 정류장 1', '가상구역', '2030-06-15'],
    ['90002', '테스트 정류장 2', '제외구역', '2030-06-15'],
    ['90003', '테스트 정류장 3', '가상구역', ''],
    ['90004', '테스트 정류장 4', '제외구역', ''],
    ['90005', '테스트 정류장 5', '다른제외', '2030-06-15'],
    ['90006', '테스트 정류장 6', '', '   '],
    ['90007', '테스트 정류장 7', '', '2030-06-16'],
  );
  assert.deepEqual(parseSaleRows(text, ['제외구역', '다른제외']), {
    ok: true,
    rows: [
      { arsNo: '90001', stopName: '테스트 정류장 1', endDate: '2030-06-15' },
      { arsNo: '90007', stopName: '테스트 정류장 7', endDate: '2030-06-16' },
    ],
    // 90004는 두 이유에 모두 걸리지만 지역 구분으로 한 번만 센다.
    excludedCount: 3,
    noEndDateCount: 2,
  });
});

test('제외할 지역 구분이 비었으면 지역 구분으로는 빼지 않는다', () => {
  const text = tsv(SALE_HEADER, ['90001', '테스트 정류장 1', '제외구역', '2030-06-15'], ['90002', '테스트 정류장 2', '', '']);
  const result = parseSaleRows(text, []);
  assert.deepEqual(result.rows.map((row) => row.arsNo), ['90001']);
  assert.equal(result.excludedCount, 0);
  assert.equal(result.noEndDateCount, 1);
});

test('지역 구분은 앞뒤 공백만 빼고 완전히 같을 때만 제외한다', () => {
  const text = tsv(
    SALE_HEADER,
    ['90001', '테스트 정류장 1', ' ABC ', '2030-06-15'],
    ['90002', '테스트 정류장 2', 'ABC 구역', '2030-06-15'],
    ['90003', '테스트 정류장 3', 'AB', '2030-06-15'],
    ['90004', '테스트 정류장 4', 'abc', '2030-06-15'],
    ['90005', '테스트 정류장 5', 'A BC', '2030-06-15'],
  );
  const result = parseSaleRows(text, ['  ABC']);
  assert.deepEqual(result.rows.map((row) => row.arsNo), ['90002', '90003', '90004', '90005']);
  assert.equal(result.excludedCount, 1);
});

test('판매 목록의 제목 줄이 다시 나오거나 빈 줄이 있어도 어느 쪽에도 세지 않는다', () => {
  const text = csv(
    [...SALE_HEADER, '비고'],
    ['90001', '테스트 정류장 1', '가상구역', '2030-06-15', ''],
    ['', '', '', '', '합계'],
    [...SALE_HEADER, '비고'],
    ['90002', '테스트 정류장 2', '가상구역', '', ''],
  );
  assert.deepEqual(parseSaleRows(text, ['지역 구분']), {
    ok: true,
    rows: [{ arsNo: '90001', stopName: '테스트 정류장 1', endDate: '2030-06-15' }],
    noEndDateCount: 1,
    excludedCount: 0,
  });
});

test('판매 목록에 빠진 칸이 있으면 어느 칸인지 알려 준다', () => {
  assertMissing(parseSaleRows(tsv(['정류장코드', '정류장명', '광고종료일'], ['90001', '테스트 정류장 1', '2030-06-15']), []), ['지역 구분']);
  assertMissing(parseSaleRows('', ['제외구역']), SALE_HEADER);
});

// ─── 제외할 지역 구분 칸 ─────────────────────────────────────────────────────

test('제외할 지역 구분은 쉼표나 줄바꿈으로 나눈다', () => {
  assert.deepEqual(parseExcludedRegions('가상구역'), ['가상구역']);
  assert.deepEqual(parseExcludedRegions('가상구역,제외구역\n다른구역\r\n넷째'), ['가상구역', '제외구역', '다른구역', '넷째']);
});

test('제외할 지역 구분의 빈 값과 겹치는 값은 버린다', () => {
  assert.deepEqual(parseExcludedRegions(' 가상구역 , ,제외구역,, 가상구역\n\n'), ['가상구역', '제외구역']);
});

test('제외할 지역 구분 칸이 비었으면 빈 목록이다', () => {
  for (const input of ['', '   ', ' , \n ,']) assert.deepEqual(parseExcludedRegions(input), [], JSON.stringify(input));
});

test('이름 가운데에 공백이 있는 지역 구분도 적은 그대로 제외된다', () => {
  const text = tsv(SALE_HEADER, ['90001', '테스트 정류장 1', '가상 구역', '2030-06-15'], ['90002', '테스트 정류장 2', '가상구역', '2030-06-15']);
  const result = parseSaleRows(text, parseExcludedRegions(' 가상 구역 '));
  assert.deepEqual(result.rows.map((row) => row.arsNo), ['90002']);
  assert.equal(result.excludedCount, 1);
});
