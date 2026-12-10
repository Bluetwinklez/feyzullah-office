// Birleştirmeden önce dalda test: bir görev dalındaki işler bitince (hiçbiri sürmüyorken) projenin
// testleri o dalın çalışma kopyasında çalışır, sonuç kartlara yazılır. Böylece "Dalı birleştir" ya da
// "PR aç" düğmesine basmadan önce dalın testleri geçip geçmediği görülür (Devin / Cursor gibi).

const ACTIVE = new Set(['todo', 'doing', 'review', 'redo']);

/**
 * Test edilmesi gereken dallar: aynı depo+dal kartları gruplanır. Grupta süren iş yoksa, en az bir
 * kart bittiyse (done / needs-work), dal birleştirilmemiş/atılmamışsa, çalışma kopyası varsa ve son
 * testten sonra yeni bir iş bittiyse döner. Dönüş: [{ repo, branch, worktree, ids, lastEnd }].
 */
export function branchesToTest(board, { exists = () => true } = {}) {
  const groups = new Map();
  for (const c of board ?? []) {
    if (!c?.branch || !c.repo) continue;
    const key = `${c.repo}|${c.branch}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(c);
  }
  const out = [];
  for (const cards of groups.values()) {
    if (cards.some((c) => ACTIVE.has(c.status) || c.merged || c.discarded)) continue;
    const finished = cards.filter((c) => ['done', 'needs-work'].includes(c.status));
    if (!finished.length) continue;
    const worktree = cards.find((c) => c.worktree)?.worktree;
    if (!worktree || !exists(worktree)) continue;
    const lastEnd = Math.max(...finished.map((c) => c.endAt ?? c.at ?? 0));
    const testedAt = Math.max(0, ...cards.map((c) => c.preTestAt ?? 0));
    if (testedAt >= lastEnd || cards.some((c) => c.preTest === 'çalışıyor')) continue;
    out.push({ repo: cards[0].repo, branch: cards[0].branch, worktree, ids: cards.map((c) => c.id), lastEnd });
  }
  return out;
}

/** Test sonucu → kart alanları. r: runProjectTests dönüşü. */
export function preTestFields(r, now = Date.now()) {
  if (!r?.ran) return { preTest: 'test komutu bulunamadı', preTestTail: null, preTestAt: now };
  return { preTest: `${r.ok ? 'geçti' : 'BAŞARISIZ'} (${r.tool})`, preTestTail: r.ok ? null : r.tail ?? null, preTestAt: now };
}

/**
 * Sırayla çalışan kuyruk (aynı anda bir test; makine yorulmasın). run(job) → Promise.
 * Aynı dal kuyruktayken yeniden eklenmez.
 */
export function createTestQueue(run) {
  const queue = [];
  const keys = new Set();
  let busy = false;
  const next = async () => {
    if (busy || !queue.length) return;
    busy = true;
    const job = queue.shift();
    try { await run(job); } catch {} finally {
      keys.delete(`${job.repo}|${job.branch}`);
      busy = false;
      next();
    }
  };
  return {
    add(job) {
      const key = `${job.repo}|${job.branch}`;
      if (keys.has(key)) return false;
      keys.add(key); queue.push(job); next();
      return true;
    },
    get size() { return queue.length + (busy ? 1 : 0); },
  };
}
