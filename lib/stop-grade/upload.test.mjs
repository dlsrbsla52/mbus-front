import assert from 'node:assert/strict';
import test from 'node:test';
import { UPLOAD_CHUNK_SIZE, chunkRows, mergeRouteImports, sendChunks } from './upload.ts';

const numbers = (count) => Array.from({ length: count }, (_, i) => i + 1);
const linesOf = (count) => numbers(count).map((lineNo) => ({ lineNo, stopId: String(900000000 + lineNo) }));
const sizesOf = (chunks) => chunks.map((chunk) => chunk.length);
const nextTick = () => new Promise((resolve) => setImmediate(resolve));

/** 보낸 묶음을 적어 두고, `failAt`번째(0부터) 호출에서 실패하는 서버. */
const server = (failAt = -1, error = new Error('더미 실패')) => {
  const sent = [];
  let calls = 0;
  return {
    sent,
    error,
    get calls() {
      return calls;
    },
    send: async (rows) => {
      const call = calls++;
      await nextTick();
      if (call === failAt) throw error;
      sent.push(...rows);
      return { first: rows[0], count: rows.length };
    },
  };
};

// ─── 나누기 ──────────────────────────────────────────────────────────────────

test('1,000줄까지는 한 번에, 1,001줄부터 나눠 보낸다', () => {
  assert.equal(UPLOAD_CHUNK_SIZE, 1000);
  assert.deepEqual(chunkRows([]), []);
  assert.deepEqual(sizesOf(chunkRows(numbers(1))), [1]);
  assert.deepEqual(sizesOf(chunkRows(numbers(999))), [999]);
  assert.deepEqual(sizesOf(chunkRows(numbers(1000))), [1000]);
  assert.deepEqual(sizesOf(chunkRows(numbers(1001))), [1000, 1]);
  assert.deepEqual(sizesOf(chunkRows(numbers(2000))), [1000, 1000]);
  assert.deepEqual(sizesOf(chunkRows(numbers(2001))), [1000, 1000, 1]);
});

test('2,500줄은 세 번에 나누고 줄 번호는 전체에서 이어진다', () => {
  const rows = linesOf(2500);
  const chunks = chunkRows(rows);
  assert.deepEqual(sizesOf(chunks), [1000, 1000, 500]);
  assert.deepEqual(chunks.map((chunk) => [chunk[0].lineNo, chunk.at(-1).lineNo]), [[1, 1000], [1001, 2000], [2001, 2500]]);
  assert.deepEqual(chunks.flat(), rows);
});

test('묶음 크기를 바꿀 수 있고 받은 목록은 바뀌지 않는다', () => {
  const rows = [1, 2, 3, 4, 5];
  assert.deepEqual(chunkRows(rows, 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(chunkRows(rows, 5), [[1, 2, 3, 4, 5]]);
  assert.deepEqual(chunkRows(rows, 1), [[1], [2], [3], [4], [5]]);
  assert.deepEqual(rows, [1, 2, 3, 4, 5]);
});

test('묶음 크기가 1보다 작으면 던진다', () => {
  assert.deepEqual(chunkRows([1, 2], 1), [[1], [2]]);
  assert.throws(() => chunkRows([1, 2], 0));
  assert.throws(() => chunkRows([1, 2], -1));
});

// ─── 보내기 ──────────────────────────────────────────────────────────────────

test('묶음을 차례로 모두 보내고 응답을 보낸 순서로 돌려준다', async () => {
  const api = server();
  const result = await sendChunks([[1, 2], [3, 4], [5]], api.send);
  assert.deepEqual(result, {
    results: [{ first: 1, count: 2 }, { first: 3, count: 2 }, { first: 5, count: 1 }],
    nextIndex: 3,
    error: null,
    handledRows: 0,
  });
  assert.deepEqual(api.sent, [1, 2, 3, 4, 5]);
});

test('앞 묶음이 끝난 뒤에 다음 묶음을 보낸다(동시에 보내지 않는다)', async () => {
  const log = [];
  await sendChunks([[1], [2], [3]], async ([row]) => {
    log.push(`시작 ${row}`);
    await nextTick();
    await nextTick();
    log.push(`끝 ${row}`);
  });
  assert.deepEqual(log, ['시작 1', '끝 1', '시작 2', '끝 2', '시작 3', '끝 3']);
});

test('묶음 하나를 보낼 때마다 진행을 알린다', async () => {
  const progress = [];
  await sendChunks([[1], [2], [3]], server().send, { onProgress: (done, total) => progress.push([done, total]) });
  assert.deepEqual(progress, [[1, 3], [2, 3], [3, 3]]);
});

test('보낼 묶음이 없으면 아무것도 보내지 않고 끝난다', async () => {
  const api = server();
  assert.deepEqual(await sendChunks([], api.send), { results: [], nextIndex: 0, error: null, handledRows: 0 });
  assert.deepEqual(await sendChunks([[1], [2]], api.send, { startAt: 2 }), { results: [], nextIndex: 2, error: null, handledRows: 0 });
  assert.equal(api.calls, 0);
});

test('중간에 실패하면 멈추고 실패한 묶음과 이유를 알려 준다', async () => {
  const api = server(1);
  const progress = [];
  const result = await sendChunks([[1], [2], [3]], api.send, { onProgress: (done, total) => progress.push([done, total]) });
  assert.deepEqual(result.results, [{ first: 1, count: 1 }]);
  assert.equal(result.nextIndex, 1);
  assert.equal(result.error, api.error);
  assert.equal(api.calls, 2, '실패한 뒤의 묶음은 보내지 않는다');
  assert.deepEqual(progress, [[1, 3]]);
});

test('첫 묶음이나 마지막 묶음이 실패해도 그 자리를 알려 준다', async () => {
  const first = await sendChunks([[1], [2]], server(0).send);
  assert.deepEqual([first.results.length, first.nextIndex], [0, 0]);
  assert.notEqual(first.error, null);
  const last = await sendChunks([[1], [2]], server(1).send);
  assert.deepEqual([last.results.length, last.nextIndex], [1, 1]);
  assert.notEqual(last.error, null);
});

test('보내는 함수가 바로 던져도 이 함수는 던지지 않는다', async () => {
  const error = new Error('더미 실패');
  const result = await sendChunks([[1], [2]], () => {
    throw error;
  });
  assert.deepEqual(result.results, []);
  assert.equal(result.nextIndex, 0);
  assert.equal(result.error, error);
});

test('실패한 묶음부터 이어서 보내면 앞서 보낸 줄은 다시 보내지 않는다', async () => {
  const rows = linesOf(2500);
  const chunks = chunkRows(rows);
  const api = server(1);
  const progress = [];
  const onProgress = (done, total) => progress.push([done, total]);

  const stopped = await sendChunks(chunks, api.send, { onProgress });
  assert.equal(stopped.nextIndex, 1);
  assert.deepEqual(progress, [[1, 3]]);

  const resumed = await sendChunks(chunks, api.send, { startAt: stopped.nextIndex, onProgress });
  assert.equal(resumed.error, null);
  assert.equal(resumed.nextIndex, 3);
  // 이번에 보낸 묶음의 응답만 온다. 진행은 앞서 보낸 것까지 센다.
  assert.deepEqual(resumed.results.map((result) => [result.first.lineNo, result.count]), [[1001, 1000], [2001, 500]]);
  assert.deepEqual(progress, [[1, 3], [2, 3], [3, 3]]);
  assert.deepEqual(api.sent, rows);
});

test('이어서 보내다 또 실패해도 전체에서 몇 번째 묶음인지 알려 준다', async () => {
  const result = await sendChunks([[1], [2], [3], [4]], server(1).send, { startAt: 1 });
  assert.deepEqual(result.results, [{ first: 2, count: 1 }]);
  assert.equal(result.nextIndex, 2);
  assert.notEqual(result.error, null);
});

// ─── 노선정류소 응답 합치기 ──────────────────────────────────────────────────

test('나눠 보낸 노선정류소 응답의 개수를 더하고 거절 목록을 순서대로 잇는다', () => {
  const rejected = (stopId) => ({ stopId, reason: '더미 이유' });
  const responses = [
    { insertedCount: 990, existingCount: 8, rejectedCount: 2, rejected: [rejected('1'), rejected('')] },
    { insertedCount: 0, existingCount: 1000, rejectedCount: 0, rejected: [] },
    { insertedCount: 3, existingCount: 4, rejectedCount: 1, rejected: [rejected('3')] },
  ];
  const before = structuredClone(responses);
  assert.deepEqual(mergeRouteImports(responses), {
    insertedCount: 993,
    existingCount: 1012,
    rejectedCount: 3,
    rejected: [rejected('1'), rejected(''), rejected('3')],
  });
  assert.deepEqual(responses, before);
});

test('합칠 노선정류소 응답이 없으면 모두 0이다', () => {
  assert.deepEqual(mergeRouteImports([]), { insertedCount: 0, existingCount: 0, rejectedCount: 0, rejected: [] });
});
