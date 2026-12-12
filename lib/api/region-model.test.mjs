import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildRegionLookup,
  districtLabel,
  isRegionPair,
  isSidoCode,
  takenSigunguCodes,
  toRegion,
} from './region-model.ts';

// 공개 법정동코드만 쓴다.
const SEOUL = { code: '11', name: '서울특별시', level: 'SIDO', parentCode: null };
const GYEONGGI = { code: '41', name: '경기도', level: 'SIDO', parentCode: null };
const JONGNO = { code: '11110', name: '종로구', level: 'SIGUNGU', parentCode: '11' };
const SUWON = { code: '41110', name: '수원시', level: 'SIGUNGU', parentCode: '41' };
const lookup = buildRegionLookup([SEOUL, GYEONGGI], [JONGNO, SUWON]);

test('지역 응답: 시도는 상위 코드 칸이 빠지면 null, 모르는 단계는 실패한다', () => {
  assert.deepEqual(toRegion({ code: '11', name: '서울특별시', level: 'SIDO' }), SEOUL);
  assert.deepEqual(toRegion({ code: '11110', name: '종로구', level: 'SIGUNGU', parentCode: '11' }), JONGNO);
  assert.throws(() => toRegion({ code: '11', name: '서울특별시', level: 'DONG' }), /지역 단계/);
});

test('시도·시군구 짝: 시도 2자리, 시군구 5자리, 시군구 앞 2자리가 시도', () => {
  assert.equal(isRegionPair('11', '11110'), true);
  assert.equal(isRegionPair('41', '11110'), false);
  assert.equal(isRegionPair('11', '1111'), false);
  assert.equal(isRegionPair('가나시', '다라구'), false);
  assert.equal(isSidoCode('11'), true);
  assert.equal(isSidoCode('가나시'), false);
});

test('자치구 이름: 기준 데이터에 있으면 "시도 시군구", 없거나 짝이 틀리면 원문과 코드 확인 필요', () => {
  assert.deepEqual(districtLabel({ sidoCode: '11', sigunguCode: '11110' }, lookup), { text: '서울특별시 종로구', status: 'known' });
  assert.deepEqual(districtLabel({ sidoCode: '가나시', sigunguCode: '다라구' }, lookup), { text: '가나시 다라구', status: 'unknown' });
  // 시군구는 있지만 함께 저장한 시도가 상위가 아니다.
  assert.equal(districtLabel({ sidoCode: '41', sigunguCode: '11110' }, lookup).status, 'unknown');
  // 기준 데이터를 아직 못 읽었으면 판단하지 않고 원문을 보인다.
  assert.deepEqual(districtLabel({ sidoCode: '11', sigunguCode: '11110' }, null), { text: '11 11110', status: 'pending' });
});

test('다른 줄이 고른 시군구(자기 줄은 빼고, 빈 칸은 무시)', () => {
  const rows = [
    { sigunguCode: '11110' },
    { sigunguCode: '' },
    { sigunguCode: '41110' },
  ];
  assert.deepEqual([...takenSigunguCodes(rows, 0)], ['41110']);
  assert.deepEqual([...takenSigunguCodes(rows, 1)].sort(), ['11110', '41110']);
});
