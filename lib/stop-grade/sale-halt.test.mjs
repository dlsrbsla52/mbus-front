import assert from 'node:assert/strict';
import test from 'node:test';
import { countByOutcome, mergeSaleResponses, saleCreateHalt } from './sale.ts';
import { sendChunks } from './upload.ts';

// 지어낸 값만 쓴다.
//
// 서버는 판매분을 넣다가 예상 밖 오류가 나면 200으로 답하고 넣지 못한 줄을 `FAILED`로 준다. 앞 줄은 저장돼 있다.
// 200이어도 다음 묶음을 보내지 않고, 어디까지 넣었는지 남겨야 한다.
const row = (n) => ({ arsNo: String(90000 + n), stopName: `테스트 정류장 ${n}`, endDate: '2030-06-15' });
/** 결과 종류를 줄 순서대로 담은 응답 하나. */
const response = (...outcomes) => ({
  readyCount: 0,
  createdCount: outcomes.filter((outcome) => outcome === 'CREATED').length,
  results: outcomes.map((outcome, index) => ({ index, ...row(index), outcome, hasActiveBooking: false })),
});

/** 응답을 차례로 돌려주고 보낸 묶음을 적어 두는 서버. `Error`를 넣은 자리에서는 던진다. */
const server = (...replies) => {
  const sent = [];
  return {
    sent,
    send: async (rows) => {
      const reply = replies[sent.length];
      sent.push(rows);
      if (reply instanceof Error) throw reply;
      return reply;
    },
  };
};

const CHUNKS = [[1, 2], [3, 4], [5]];
const HALT_ERROR = new Error('더미 멈춤');
/** `at` 응답에서만 멈춘다. */
const haltAt = (at, handledRows = 1) => (reply) => (reply === at ? { handledRows, error: HALT_ERROR } : null);

// ─── 멈출지 정하기 ───────────────────────────────────────────────────────────

test('넣지 못한 줄이 없으면 멈추지 않는다', () => {
  assert.equal(saleCreateHalt(response('CREATED', 'CREATED')), null);
  assert.equal(saleCreateHalt(response('CREATED', 'INVALID', 'ALREADY_SOLD', 'DUPLICATED')), null);
  assert.equal(saleCreateHalt(response()), null);
});

test('넣지 못한 줄이 하나라도 있으면 멈추고 그 밖의 줄 수와 보여 줄 문구를 준다', () => {
  const halt = saleCreateHalt(response('CREATED', 'CREATED', 'FAILED'));
  assert.equal(halt.handledRows, 2);
  assert.ok(halt.error instanceof Error);
  assert.match(halt.error.message, /[가-힣]/);
});

test('넣지 못한 줄 뒤에 섞여 나온 형식 오류 줄도 처리한 줄로 센다', () => {
  assert.equal(saleCreateHalt(response('CREATED', 'FAILED', 'INVALID', 'FAILED', 'DUPLICATED')).handledRows, 3);
});

test('모든 줄을 넣지 못했으면 처리한 줄은 0이고 그래도 멈춘다', () => {
  const halt = saleCreateHalt(response('FAILED', 'FAILED'));
  assert.notEqual(halt, null);
  assert.equal(halt.handledRows, 0);
});

// ─── 묶음 보내기 멈추기 ──────────────────────────────────────────────────────

test('첫 묶음에서 멈추면 둘째 묶음을 보내지 않고 멈춘 응답과 이유를 남긴다', async () => {
  const replies = [{ n: 1 }, { n: 2 }, { n: 3 }];
  const api = server(...replies);
  const result = await sendChunks(CHUNKS, api.send, { haltOf: haltAt(replies[0]) });
  assert.deepEqual(api.sent, [[1, 2]]);
  assert.deepEqual(result.results, [replies[0]]);
  assert.equal(result.nextIndex, 0);
  assert.equal(result.error, HALT_ERROR);
  assert.equal(result.handledRows, 1);
});

test('가운데 묶음에서 멈추면 앞 응답과 멈춘 응답이 함께 남고 멈춘 묶음은 진행으로 알리지 않는다', async () => {
  const replies = [{ n: 1 }, { n: 2 }, { n: 3 }];
  const api = server(...replies);
  const progress = [];
  const result = await sendChunks(CHUNKS, api.send, {
    haltOf: haltAt(replies[1]),
    onProgress: (done, total) => progress.push([done, total]),
  });
  assert.deepEqual(api.sent, [[1, 2], [3, 4]]);
  assert.deepEqual(result.results, [replies[0], replies[1]]);
  assert.equal(result.nextIndex, 1);
  assert.deepEqual(progress, [[1, 3]]);
});

test('마지막 묶음이나 하나뿐인 묶음에서 멈춰도 끝난 것으로 보지 않는다', async () => {
  const replies = [{ n: 1 }, { n: 2 }, { n: 3 }];
  const last = await sendChunks(CHUNKS, server(...replies).send, { haltOf: haltAt(replies[2]) });
  assert.equal(last.nextIndex, 2);
  assert.ok(last.nextIndex < CHUNKS.length);
  assert.equal(last.error, HALT_ERROR);
  assert.equal(last.results.length, 3);

  const only = await sendChunks([[1, 2]], server(replies[0]).send, { haltOf: haltAt(replies[0]) });
  assert.equal(only.nextIndex, 0);
  assert.equal(only.error, HALT_ERROR);
  assert.deepEqual(only.results, [replies[0]]);
});

test('처리한 줄이 0이어도 멈춘다', async () => {
  const replies = [{ n: 1 }, { n: 2 }];
  const api = server(...replies);
  const result = await sendChunks([[1], [2]], api.send, { haltOf: haltAt(replies[0], 0) });
  assert.equal(api.sent.length, 1);
  assert.deepEqual([result.nextIndex, result.handledRows, result.error], [0, 0, HALT_ERROR]);
});

test('중간 묶음부터 보내다 멈춰도 전체에서 몇 번째 묶음인지 알려 준다', async () => {
  const replies = [{ n: 2 }, { n: 3 }];
  const result = await sendChunks(CHUNKS, server(...replies).send, { startAt: 1, haltOf: haltAt(replies[1]) });
  assert.equal(result.nextIndex, 2);
  assert.deepEqual(result.results, replies);
});

test('멈출 이유가 없으면 끝까지 보내고 처리한 줄은 0이다', async () => {
  const replies = [{ n: 1 }, { n: 2 }, { n: 3 }];
  const done = { results: replies, nextIndex: 3, error: null, handledRows: 0 };
  const progress = [];
  const onProgress = (count, total) => progress.push([count, total]);
  assert.deepEqual(await sendChunks(CHUNKS, server(...replies).send, { haltOf: () => null, onProgress }), done);
  assert.deepEqual(progress, [[1, 3], [2, 3], [3, 3]]);
  assert.deepEqual(await sendChunks(CHUNKS, server(...replies).send), done);
});

test('HTTP 오류로 멈추면 실패한 묶음의 응답은 없고 처리한 줄은 0이다', async () => {
  const error = new Error('더미 실패');
  const api = server({ n: 1 }, error, { n: 3 });
  const seen = [];
  const result = await sendChunks(CHUNKS, api.send, {
    haltOf: (reply) => {
      seen.push(reply);
      return null;
    },
  });
  assert.deepEqual(result, { results: [{ n: 1 }], nextIndex: 1, error, handledRows: 0 });
  assert.equal(result.error, error);
  assert.equal(api.sent.length, 2);
  assert.deepEqual(seen, [{ n: 1 }], '응답이 없는 묶음으로는 멈출지 묻지 않는다');
});

// ─── 판매분 넣기에 이어 붙이기 ───────────────────────────────────────────────

test('판매분 첫 묶음에 넣지 못한 줄이 있으면 둘째 묶음을 보내지 않는다', async () => {
  const api = server(response('CREATED', 'FAILED'), response('CREATED', 'CREATED'));
  const result = await sendChunks([[row(0), row(1)], [row(2), row(3)]], api.send, { haltOf: saleCreateHalt });
  assert.deepEqual(api.sent, [[row(0), row(1)]]);
  assert.equal(result.nextIndex, 0);
  assert.equal(result.handledRows, 1);
  assert.match(result.error.message, /[가-힣]/);
});

test('멈춘 응답까지 합치면 넣은 줄 수와 넣지 못한 줄이 남는다', async () => {
  const chunks = [[row(0), row(1), row(2)], [row(3), row(4), row(5)], [row(6)]];
  const api = server(response('CREATED', 'CREATED', 'ALREADY_SOLD'), response('CREATED', 'FAILED', 'INVALID'), response('CREATED'));
  const result = await sendChunks(chunks, api.send, { haltOf: saleCreateHalt });
  assert.equal(api.sent.length, 2);
  assert.equal(result.handledRows, 2);

  const merged = mergeSaleResponses(result.results, 3);
  assert.equal(merged.createdCount, 3);
  assert.deepEqual(merged.results.filter((item) => item.outcome === 'FAILED').map((item) => item.index), [4]);
  const counts = countByOutcome(merged.results);
  assert.deepEqual([counts.CREATED, counts.FAILED, counts.INVALID, counts.ALREADY_SOLD], [3, 1, 1, 1]);
});

test('하나뿐인 판매분 묶음에 넣지 못한 줄이 있으면 끝난 것으로 보지 않는다', async () => {
  const result = await sendChunks([[row(0), row(1)]], server(response('CREATED', 'FAILED')).send, { haltOf: saleCreateHalt });
  assert.equal(result.nextIndex, 0);
  assert.notEqual(result.error, null);
  assert.equal(mergeSaleResponses(result.results).createdCount, 1);
});

test('넣지 못한 줄이 없으면 다른 결과가 섞여 있어도 끝까지 보낸다', async () => {
  const api = server(response('CREATED', 'INVALID'), response('ALREADY_SOLD'));
  const result = await sendChunks([[row(0), row(1)], [row(2)]], api.send, { haltOf: saleCreateHalt });
  assert.equal(api.sent.length, 2);
  assert.deepEqual([result.nextIndex, result.error, result.handledRows], [2, null, 0]);
});
