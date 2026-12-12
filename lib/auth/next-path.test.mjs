import assert from 'node:assert/strict';
import test from 'node:test';
import { safeNextPath } from './next-path.ts';

const ORIGIN = 'https://www.example.com';
const FALLBACK = '/fallback';

const blocked = [
  null,
  '',
  'reservation',
  '//evil.com',
  '///evil.com',
  '////evil.com',
  '/\\evil.com',
  '\\\\evil.com',
  '/\\/evil.com',
  '//\\evil.com',
  '/\t/evil.com',
  '/\n/evil.com',
  '/\r/evil.com',
  '/\t\\evil.com',
  '\t//evil.com',
  ' //evil.com',
  '/a/..//evil.com',
  '/a/../\\evil.com',
  '/a/..\t//evil.com',
  '/.//evil.com',
  '/..//evil.com',
  '/%2e//evil.com',
  '/a/%2e%2e//evil.com',
  '//www.example.com@evil.com',
  '//www.example.com.evil.com',
  '//',
  'https://evil.com',
  'http:evil.com',
  'https://www.example.com/reservation',
  'javascript:alert(1)',
  'JaVaScRiPt:alert(1)',
  '/\tjavascript:alert(1)//../..//evil.com',
  'data:text/html,x',
];

for (const raw of blocked) {
  test(`막는다: ${JSON.stringify(raw)}`, () => {
    assert.equal(safeNextPath(raw, FALLBACK, ORIGIN), FALLBACK);
  });
}

const allowed = [
  ['/', '/'],
  ['/reservation', '/reservation'],
  ['/contract/detail?id=1&tab=a#top', '/contract/detail?id=1&tab=a#top'],
  ['/reservation/?next=https://evil.com', '/reservation/?next=https://evil.com'],
  // 이 사이트 안의 주소로 해석되므로 그대로 둔다. 없는 페이지면 404 로 끝난다.
  ['/%5Cevil.com', '/%5Cevil.com'],
  ['/%2Fevil.com', '/%2Fevil.com'],
  ['/javascript:alert(1)', '/javascript:alert(1)'],
  ['/@evil.com', '/@evil.com'],
  ['/a/../reservation', '/reservation'],
];

for (const [raw, expected] of allowed) {
  test(`통과시킨다: ${raw}`, () => {
    assert.equal(safeNextPath(raw, FALLBACK, ORIGIN), expected);
  });
}

// 어떤 값이 와도 돌려준 주소를 브라우저가 해석하면 이 사이트여야 한다.
test('돌려주는 주소는 항상 이 사이트다', () => {
  const parts = ['/', '\\', '..', '.', '\t', '\n', '%2e', '%5C', '%2F', 'a', ':', '@', 'evil.com', '?', '#', ' '];
  for (const a of parts) for (const b of parts) for (const c of parts) for (const d of parts) {
    const raw = `/${a}${b}${c}${d}evil.com`;
    const path = safeNextPath(raw, FALLBACK, ORIGIN);
    assert.equal(new URL(path, `${ORIGIN}/login/`).origin, ORIGIN, JSON.stringify(raw));
  }
});
