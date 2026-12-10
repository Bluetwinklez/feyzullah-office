// Uzman istatistikleri: bitmiş görev geçmişinden (ofis-history.json) başarı oranı, düzeltme turu, ortalama süre.
// Yönetici işi verirken bu özeti görür; arayüzde 📈 sayfası.
const FINAL = new Set(['done', 'needs-work', 'failed']);

/** Bitmiş kartları geçmişe ekler (aynı id bir kez, en fazla max). */
export function addHistory(history, board, max = 2000) {
  const ids = new Set(history.map((c) => c.id));
  // Uzmanın elinde olmayan sonlar (uygulama kapandı, kullanıcı iptal etti) başarıyı etkilemez.
  const add = (board ?? []).filter((c) => FINAL.has(c.status) && !ids.has(c.id) && !['uygulama kapandı', 'iptal edildi'].includes(c.error))
    .map(({ id, agentId, name, title, status, round, fixer, startedAt, endAt, usage, repo, cwd }) => ({ id, agentId, name, title, status, round: round ?? 0, fixer, startedAt, endAt, ...(usage ? { usage } : {}), ...(repo || cwd ? { project: projectOf({ repo, cwd }) } : {}) }));
  return [...history, ...add].slice(-max);
}

/** agentId → { name, total, done, needsWork, failed, redo, avgMs, successRate } */
export function expertStats(history) {
  const m = new Map();
  for (const c of history ?? []) {
    const s = m.get(c.agentId) ?? { name: c.name, total: 0, done: 0, needsWork: 0, failed: 0, redo: 0, ms: 0, timed: 0 };
    s.name = c.name ?? s.name;
    s.total++;
    if (c.status === 'done') s.done++; else if (c.status === 'needs-work') s.needsWork++; else s.failed++;
    s.redo += c.round ?? 0;
    if (c.endAt && c.startedAt != null && c.endAt >= c.startedAt) { s.ms += c.endAt - c.startedAt; s.timed++; }
    m.set(c.agentId, s);
  }
  for (const s of m.values()) { s.avgMs = s.timed ? s.ms / s.timed : null; s.successRate = s.total ? s.done / s.total : 0; delete s.ms; delete s.timed; }
  return m;
}

export function statsLine(s) {
  if (!s?.total) return '';
  const avg = s.avgMs == null ? '' : `, ort ${Math.max(1, Math.round(s.avgMs / 60_000))} dk`;
  return `${s.total} görev, %${Math.round(s.successRate * 100)} başarı, ${s.redo} düzeltme turu${avg}`;
}

/** Kartın projesi: deponun ya da klasörün son parçası. */
export function projectOf(card) {
  if (card?.project) return card.project;
  const p = String(card?.repo || card?.cwd || '').replace(/[\\/]+$/, '');
  return p ? p.split(/[\\/]/).pop() : '(klasörsüz)';
}

const dayKey = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/**
 * Maliyet raporu: geçmiş + panodaki kartların token ve dolar toplamı, son `days` gün için gün gün
 * ve proje proje. Dolar yalnız maliyet bildiren motorlarda (Claude) vardır; token hepsinde.
 * Dönüş: { days: [{ day, tasks, tokens, cost }], projects: [{ name, tasks, tokens, cost }], total }.
 */
export function costReport(history = [], board = [], { now = Date.now(), days = 7 } = {}) {
  const cards = new Map();
  for (const c of [...history, ...board]) if (c?.id && c.usage) cards.set(c.id, c);
  const keys = Array.from({ length: days }, (_, i) => dayKey(now - (days - 1 - i) * 86_400_000));
  const byDay = new Map(keys.map((k) => [k, { day: k, tasks: 0, tokens: 0, cost: 0 }]));
  const byProject = new Map();
  const total = { tasks: 0, tokens: 0, cost: 0 };
  const add = (s, c) => { s.tasks++; s.tokens += (c.usage.in ?? 0) + (c.usage.out ?? 0); s.cost = Math.round((s.cost + (c.usage.cost ?? 0)) * 1e4) / 1e4; };
  for (const c of cards.values()) {
    const when = c.endAt ?? c.at ?? c.startedAt;
    const day = when ? byDay.get(dayKey(when)) : null;
    if (!day) continue; // pencerenin dışında
    add(day, c);
    const name = projectOf(c);
    if (!byProject.has(name)) byProject.set(name, { name, tasks: 0, tokens: 0, cost: 0 });
    add(byProject.get(name), c);
    add(total, c);
  }
  const projects = [...byProject.values()].sort((a, b) => b.cost - a.cost || b.tokens - a.tokens);
  return { days: [...byDay.values()], projects, total };
}
