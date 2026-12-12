import assert from 'node:assert/strict';
import test from 'node:test';
import { parseSellerListQuery, sellerListQueryValues } from './seller-list.ts';

const TODAY = '2030-06-15';
const SIZES = [10, 20, 50, 100, 200];
const params = (entries) => new URLSearchParams(entries);

test('주소 검색 값이 없으면 오늘·전체 유형·첫 페이지·기본 행 수', () => {
  assert.deepEqual(parseSellerListQuery(params({}), TODAY, SIZES, 20), {
    date: TODAY,
    sellerType: undefined,
    keyword: '',
    page: 0,
    size: 20,
  });
});

test('주소 검색 값을 읽고, 형식이 틀린 값은 기본값으로 둔다', () => {
  assert.deepEqual(
    parseSellerListQuery(params({ date: '2030-07-01', type: 'NONE', q: ' kim ', page: '3', size: '50' }), TODAY, SIZES, 20),
    { date: '2030-07-01', sellerType: 'NONE', keyword: 'kim', page: 3, size: 50 },
  );
  assert.deepEqual(
    parseSellerListQuery(params({ date: '2030-02-30', type: 'FREELANCE', page: '-1', size: '7' }), TODAY, SIZES, 20),
    { date: TODAY, sellerType: undefined, keyword: '', page: 0, size: 20 },
  );
});

test('조건 → 주소 검색 값: 기본값은 지운다', () => {
  assert.deepEqual(sellerListQueryValues({ date: TODAY, keyword: ' ', page: 0, size: 20 }, TODAY, 20), {
    date: undefined,
    type: undefined,
    q: undefined,
    page: undefined,
    size: undefined,
  });
  assert.deepEqual(
    sellerListQueryValues({ date: '2030-07-01', sellerType: 'SALARIED', keyword: 'kim', page: 2, size: 50 }, TODAY, 20),
    { date: '2030-07-01', type: 'SALARIED', q: 'kim', page: '2', size: '50' },
  );
});
