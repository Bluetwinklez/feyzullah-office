import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addHistory, expertStats, statsLine } from '../src/stats.js';

const card = (id, agentId, status, mins, round = 0) => ({ id, agentId, name: agentId.toUpperCase(), status, round, startedAt: 0, endAt: mins * 60_000 });

test('uzman istatistiği: bitti / düzeltilmeli / hata / tur / ortalama süre', () => {
  const s = expertStats([card('1', 'fe', 'done', 2), card('2', 'fe', 'done', 4, 1), card('3', 'fe', 'needs-work', 6, 2), card('4', 'be', 'failed', 1)]);
  const fe = s.get('fe');
  assert.deepEqual([fe.total, fe.done, fe.needsWork, fe.failed, fe.redo], [3, 2, 1, 0, 3]);
  assert.equal(fe.avgMs, 4 * 60_000);
  assert.equal(Math.round(fe.successRate * 100), 67);
  assert.match(statsLine(fe), /3 görev.*%67 başarı.*ort 4 dk/);
  assert.equal(statsLine(undefined), '');
});

test('geçmiş: yalnız bitmiş kartlar, aynı id bir kez, sınırlı', () => {
  let h = [];
  h = addHistory(h, [card('1', 'fe', 'done', 1), { id: '2', status: 'doing' }]);
  h = addHistory(h, [card('1', 'fe', 'done', 1)]);
  assert.deepEqual(h.map((c) => c.id), ['1']);
  h = addHistory(h, Array.from({ length: 10 }, (_, i) => card(`x${i}`, 'fe', 'done', 1)), 5);
  assert.equal(h.length, 5);
});

test('uygulama kapandı / iptal edildi kartları uzman başarısını etkilemez', () => {
  const h = addHistory([], [{ id: 'a', agentId: 'fe', status: 'failed', error: 'uygulama kapandı' }, { id: 'b', agentId: 'fe', status: 'failed', error: 'iptal edildi' }, { id: 'c', agentId: 'fe', status: 'failed', error: 'çöktü' }]);
  assert.deepEqual(h.map((c) => c.id), ['c']);
});

test('maliyet raporu: son günler ve projeler; geçmiş ile pano birleşir, aynı kart bir kez sayılır', async () => {
  const { costReport, projectOf } = await import('../src/stats.js');
  const now = new Date(2026, 11, 10, 15, 0).getTime();
  const day = 86_400_000;
  const u = (inp, out, cost = 0) => ({ in: inp, out, cost });
  const history = addHistory([], [
    { id: 'h1', agentId: 'fe', status: 'done', startedAt: now - day, endAt: now - day, usage: u(1000, 500, 0.25), repo: 'C:\\Users\\me\\web' },
    { id: 'h2', agentId: 'be', status: 'failed', error: 'çöktü', startedAt: now - 30 * day, endAt: now - 30 * day, usage: u(9, 9, 9), cwd: '/home/me/api' },
  ]);
  assert.equal(history[0].project, 'web');
  assert.deepEqual(history[0].usage, u(1000, 500, 0.25));
  const board = [
    { id: 'h1', status: 'done', endAt: now - day, usage: u(1000, 500, 0.25), repo: 'C:\\Users\\me\\web' },
    { id: 'b1', status: 'done', at: now - 3600_000, usage: u(200, 100, 0.1), cwd: '/home/me/api/' },
    { id: 'b2', status: 'doing', at: now, usage: u(50, 50) },
    { id: 'b3', status: 'doing', at: now },
  ];
  const r = costReport(history, board, { now, days: 7 });
  assert.equal(r.days.length, 7);
  assert.equal(r.days[6].day, '2026-12-10');
  assert.deepEqual([r.days[6].tasks, r.days[6].tokens, r.days[6].cost], [2, 400, 0.1]);
  assert.deepEqual([r.days[5].tasks, r.days[5].tokens, r.days[5].cost], [1, 1500, 0.25]);
  assert.deepEqual(r.projects.map((p) => [p.name, p.tasks, p.cost]), [['web', 1, 0.25], ['api', 1, 0.1], ['(klasörsüz)', 1, 0]]);
  assert.deepEqual(r.total, { tasks: 3, tokens: 1900, cost: 0.35 });
  assert.equal(projectOf({}), '(klasörsüz)');
});
