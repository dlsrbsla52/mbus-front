import assert from 'node:assert/strict';
import test from 'node:test';
import { kakaoMapUrl } from './link.ts';

// 지어낸 이름과 좌표다.
const stop = (overrides = {}) => ({ stopName: 'TEST-1', xCrd: '127.1234', yCrd: '37.5678', ...overrides });

test('이름, 위도, 경도 순서로 카카오맵 링크를 만든다', () => {
  assert.equal(kakaoMapUrl(stop()), 'https://map.kakao.com/link/map/TEST-1,37.5678,127.1234');
});

test('이름은 주소에 쓸 수 있게 바꾼다(쉼표도 바꾼다)', () => {
  assert.equal(
    kakaoMapUrl(stop({ stopName: '가 나' })),
    'https://map.kakao.com/link/map/%EA%B0%80%20%EB%82%98,37.5678,127.1234',
  );
  assert.equal(
    kakaoMapUrl(stop({ stopName: 'A,B/C?D#E&F%G' })),
    'https://map.kakao.com/link/map/A%2CB%2FC%3FD%23E%26F%25G,37.5678,127.1234',
  );
});

test('좌표가 하나라도 없으면 링크가 없다', () => {
  assert.notEqual(kakaoMapUrl(stop()), null);
  assert.equal(kakaoMapUrl({ stopName: 'TEST-1' }), null);
  assert.equal(kakaoMapUrl({ stopName: 'TEST-1', xCrd: '127.1234' }), null);
  assert.equal(kakaoMapUrl({ stopName: 'TEST-1', yCrd: '37.5678' }), null);
  assert.equal(kakaoMapUrl(stop({ xCrd: '' })), null);
  assert.equal(kakaoMapUrl(stop({ yCrd: '' })), null);
  assert.equal(kakaoMapUrl(stop({ yCrd: '  ' })), null);
});

test('좌표가 숫자가 아니면 링크가 없다', () => {
  assert.notEqual(kakaoMapUrl(stop()), null);
  for (const value of ['abc', '37.5abc', '37,5', 'NaN']) {
    assert.equal(kakaoMapUrl(stop({ yCrd: value })), null, `위도 ${value}`);
    assert.equal(kakaoMapUrl(stop({ xCrd: value })), null, `경도 ${value}`);
  }
});

test('위도 90, 경도 180을 벗어나면 링크가 없다', () => {
  for (const [xCrd, yCrd] of [['180', '90'], ['-180', '-90']]) {
    assert.equal(kakaoMapUrl(stop({ xCrd, yCrd })), `https://map.kakao.com/link/map/TEST-1,${yCrd},${xCrd}`);
  }
  for (const yCrd of ['90.0001', '-90.0001', '127.1234']) assert.equal(kakaoMapUrl(stop({ yCrd })), null, `위도 ${yCrd}`);
  for (const xCrd of ['180.0001', '-180.0001']) assert.equal(kakaoMapUrl(stop({ xCrd })), null, `경도 ${xCrd}`);
});
