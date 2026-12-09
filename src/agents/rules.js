// Proje kural dosyaları (AGENTS.md, CLAUDE.md, GEMINI.md, .cursorrules, copilot-instructions.md).
// Her CLI kendi dosyasını zaten okur (Claude → CLAUDE.md, Codex → AGENTS.md); ötekileri görmez.
// Ofis, görevin klasöründen deponun köküne kadar bulduğu dosyaları motorun okumadıklarıyla
// birlikte göreve ekler: Codex'e giden iş CLAUDE.md'deki kuralları, Reality Checker AGENTS.md'yi de görür.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';

export const RULE_FILES = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', '.cursorrules', join('.github', 'copilot-instructions.md')];
/** Motorun kendiliğinden okuduğu dosyalar: bunlar tekrar eklenmez. */
export const NATIVE = { claude: ['CLAUDE.md'], codex: ['AGENTS.md'], antigravity: ['GEMINI.md', 'AGENTS.md'] };
const PER_FILE = 3000;
const TOTAL = 6000;

/**
 * cwd'den yukarı, deponun köküne (.git bulunan klasör) kadar kural dosyalarını toplar; depo dışında
 * yalnız cwd'ye bakar. Yakındaki dosya önce gelir. Dönüş: [{ name, rel, text }].
 */
export async function findRules(cwd, { readImpl = (f) => readFile(f, 'utf8') } = {}) {
  if (!cwd || !isAbsolute(cwd)) return []; // göreli yol Ofis'in kendi klasörüne göre çözülürdü
  const start = resolve(cwd);
  const dirs = [];
  for (let d = start; ; d = dirname(d)) {
    dirs.push(d);
    if (existsSync(join(d, '.git')) || dirname(d) === d || dirs.length > 12) break;
  }
  if (!existsSync(join(dirs.at(-1), '.git'))) dirs.splice(1); // depo yoksa üst klasörlere çıkılmaz
  const found = [];
  for (const d of dirs) {
    for (const name of RULE_FILES) {
      const file = join(d, name);
      if (!existsSync(file)) continue;
      const text = String(await readImpl(file).catch(() => '')).trim();
      if (text) found.push({ name: name.split(/[\\/]/).pop(), rel: relative(start, file) || name, text });
    }
  }
  return found;
}

/** Motorun kendisi okumadığı kural dosyalarından görevin başına eklenecek metin ('' = eklenecek yok). */
export function rulesPrompt(rules, engine) {
  const skip = new Set(NATIVE[engine] ?? []);
  let left = TOTAL;
  const parts = [];
  for (const r of rules ?? []) {
    if (skip.has(r.name) || left <= 0) continue;
    const body = r.text.length > Math.min(PER_FILE, left) ? `${r.text.slice(0, Math.min(PER_FILE, left))}\n… (kırpıldı)` : r.text;
    left -= body.length;
    parts.push(`--- ${r.rel.replace(/\\/g, '/')} ---\n${body}`);
  }
  if (!parts.length) return '';
  return `Projenin kural dosyaları (işi bunlara uyarak yap; bir işi kontrol ediyorsan kurallara uyulup uyulmadığına da bak):\n${parts.join('\n\n')}\n--- kurallar sonu ---\n\n`;
}
