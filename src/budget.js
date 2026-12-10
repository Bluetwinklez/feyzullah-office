// Günlük harcama sınırı: bugünün görev kullanımı (dolar ve/veya token) ayarlanan sınıra yaklaşınca uyarı,
// geçince yeni komut kabul edilmez (zamanlanmış komutlar kuyrukta bekler, ertesi gün çalışır).
// Kaynak: stats.costReport'un bugünkü satırı. Dolar yalnız maliyet bildiren motorlarda (Claude) vardır.

export const WARN_AT = 0.8;

/** Ayar değerini doğrular: 0 (kapalı) ya da pozitif sayı. Hatalıysa hata metni, değilse null. */
export function budgetError(key, v) {
  if (!Number.isFinite(v) || v < 0) return `${key}: 0 ya da pozitif bir sayı olmalı`;
  if (key === 'dailyBudgetUsd' && v > 100_000) return 'günlük dolar sınırı en fazla 100000';
  if (key === 'dailyBudgetTokens' && (!Number.isInteger(v) || v > 1e11)) return 'günlük token sınırı tam sayı olmalı';
  return null;
}

/**
 * costs: costReport sonucu; limits: { usd, tokens } (0/boş = sınırsız).
 * Dönüş: { level: 'ok'|'warn'|'over', usd, tokens, limits, text }.
 */
export function budgetState(costs, { usd = 0, tokens = 0 } = {}) {
  const today = costs?.days?.at(-1) ?? { cost: 0, tokens: 0 };
  const parts = [];
  let ratio = 0;
  if (usd > 0) { ratio = Math.max(ratio, today.cost / usd); parts.push(`$${today.cost.toFixed(2)} / $${usd}`); }
  if (tokens > 0) { ratio = Math.max(ratio, today.tokens / tokens); parts.push(`${today.tokens.toLocaleString('tr-TR')} / ${tokens.toLocaleString('tr-TR')} token`); }
  const level = !parts.length ? 'ok' : ratio >= 1 ? 'over' : ratio >= WARN_AT ? 'warn' : 'ok';
  return { level, usd: today.cost, tokens: today.tokens, limits: { usd, tokens }, text: parts.length ? `Bugün ${parts.join(' · ')}` : '' };
}

/** Gün içinde bir kez bildirilecek eşik: 'warn' / 'over' ya da null. seen: { day, warn, over } (değiştirilir). */
export function budgetNotice(state, seen, day) {
  if (seen.day !== day) { seen.day = day; seen.warn = false; seen.over = false; }
  if (state.level === 'over' && !seen.over) { seen.over = true; seen.warn = true; return 'over'; }
  if (state.level === 'warn' && !seen.warn) { seen.warn = true; return 'warn'; }
  return null;
}
