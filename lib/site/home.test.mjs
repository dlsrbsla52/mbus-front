import assert from 'node:assert/strict';
import test from 'node:test';
import {
  initialRevealPhase,
  isAutoplaying,
  marqueeDuration,
  nextIndex,
  segmentState,
  splitIntoRows,
  youtubeEmbedUrl,
  youtubeThumbnailUrl,
} from './home.ts';

test('정류장 화면 광고는 마지막 다음에 처음으로 돌아간다', () => {
  assert.equal(nextIndex(0, 3), 1);
  assert.equal(nextIndex(1, 3), 2);
  assert.equal(nextIndex(2, 3), 0);
  assert.equal(nextIndex(0, 1), 0);
  assert.equal(nextIndex(4, 0), 0);
});

test('자동 전환은 움직임 줄이기 설정이면 멈춘 채로 시작하고, 사용자가 누른 버튼이 설정보다 앞선다', () => {
  assert.equal(isAutoplaying(null, false), true);
  assert.equal(isAutoplaying(null, true), false);
  assert.equal(isAutoplaying(true, true), true);
  assert.equal(isAutoplaying(false, false), false);
});

test('진행 막대는 지나간 칸·지금 칸·다음 칸을 나눈다', () => {
  assert.deepEqual(
    [0, 1, 2].map((index) => segmentState(index, 1)),
    ['done', 'current', 'upcoming'],
  );
  assert.deepEqual(
    [0, 1, 2].map((index) => segmentState(index, 0)),
    ['current', 'upcoming', 'upcoming'],
  );
});

test('등장 효과는 화면 아래에 있는 요소에만 쓰고, 움직임 줄이기 설정이면 쓰지 않는다', () => {
  assert.equal(initialRevealPhase(1200, 800, false), 'hidden');
  assert.equal(initialRevealPhase(400, 800, false), 'static');
  assert.equal(initialRevealPhase(-300, 800, false), 'static');
  assert.equal(initialRevealPhase(1200, 800, true), 'static');
});

test('파트너 목록을 두 줄로 나누면 앞줄이 하나 더 갖고 순서와 항목을 잃지 않는다', () => {
  const items = Array.from({ length: 33 }, (_, i) => i);
  const rows = splitIntoRows(items, 2);
  assert.deepEqual(
    rows.map((row) => row.length),
    [17, 16],
  );
  assert.deepEqual(rows.flat(), items);
  assert.deepEqual(splitIntoRows([1, 2], 2), [[1], [2]]);
  assert.deepEqual(splitIntoRows([], 2), [[], []]);
  assert.deepEqual(splitIntoRows([1, 2, 3], 0), [[1, 2, 3]]);
  assert.deepEqual(
    splitIntoRows([1, 2, 3, 4, 5, 6, 7], 3).map((row) => row.length),
    [3, 2, 2],
  );
});

test('로고 띠 시간은 항목 수에 비례한다', () => {
  assert.equal(marqueeDuration(17), '85s');
  assert.equal(marqueeDuration(10, 3), '30s');
  assert.equal(marqueeDuration(0), '5s');
});

test('소개 영상은 쿠키 없는 임베드와 i.ytimg.com 썸네일을 쓴다', () => {
  assert.equal(youtubeThumbnailUrl('5pM03VBgaKc'), 'https://i.ytimg.com/vi/5pM03VBgaKc/maxresdefault.jpg');
  assert.equal(
    youtubeEmbedUrl('5pM03VBgaKc'),
    'https://www.youtube-nocookie.com/embed/5pM03VBgaKc?rel=0&playsinline=1',
  );
  assert.equal(
    youtubeEmbedUrl('5pM03VBgaKc', true),
    'https://www.youtube-nocookie.com/embed/5pM03VBgaKc?rel=0&playsinline=1&autoplay=1',
  );
  assert.equal(youtubeThumbnailUrl('a/b?c'), 'https://i.ytimg.com/vi/a%2Fb%3Fc/maxresdefault.jpg');
});
