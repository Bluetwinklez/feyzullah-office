// GitHub issue'dan görev: komutta bir issue adresi ya da "sahip/depo#12" geçiyorsa issue'nun başlığı,
// metni ve son yorumları `gh issue view` ile okunup komuta eklenir. Görevden açılan PR issue'yu kapatır.
import { gh } from './gitwork.js';

const URL_RE = /https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/issues\/(\d+)/g;
const SHORT_RE = /(?<![\w./-])([\w.-]+)\/([\w.-]+)#(\d+)\b/g;
const MAX_BODY = 6000;
const MAX_COMMENT = 1500;

/** Komuttaki issue başvuruları: [{ owner, repo, number, ref }] (tekrarsız, en fazla 3). */
export function issueRefs(text) {
  const all = [URL_RE, SHORT_RE].flatMap((re) => [...String(text ?? '').matchAll(re)]).sort((a, b) => a.index - b.index);
  const seen = new Map();
  for (const m of all) {
    const ref = `${m[1]}/${m[2]}#${m[3]}`;
    if (!seen.has(ref.toLowerCase())) seen.set(ref.toLowerCase(), { owner: m[1], repo: m[2], number: Number(m[3]), ref });
  }
  return [...seen.values()].slice(0, 3);
}

/** `gh issue view` ile issue'yu okur: { ok, title, body, url, state, comments: [{ author, body }] }. */
export async function fetchIssue({ owner, repo, number }, { ghImpl = gh } = {}) {
  const r = await ghImpl(['issue', 'view', String(number), '-R', `${owner}/${repo}`, '--json', 'title,body,url,state,comments'], undefined);
  if (!r.ok) {
    const why = r.err || r.out || '';
    return { ok: false, error: /ENOENT|not recognized/i.test(why) ? 'GitHub CLI (gh) bulunamadı' : `issue okunamadı: ${why.slice(0, 200)}` };
  }
  try {
    const j = JSON.parse(r.out);
    const comments = (j.comments ?? []).slice(-5).map((c) => ({ author: c.author?.login ?? '?', body: String(c.body ?? '') }));
    return { ok: true, title: String(j.title ?? ''), body: String(j.body ?? ''), url: String(j.url ?? ''), state: String(j.state ?? ''), comments };
  } catch {
    return { ok: false, error: 'issue yanıtı okunamadı' };
  }
}

/** Kullanıcının komutu + okunan issue'lar → ajan ekibine gidecek komut. */
export function issueCommand(text, issues) {
  const cut = (s, n) => (s.length > n ? `${s.slice(0, n)}\n… (kırpıldı)` : s);
  const parts = issues.map(({ ref, issue }) => {
    const lines = [`GitHub issue ${ref}${issue.state && issue.state !== 'OPEN' ? ` (${issue.state.toLowerCase()})` : ''}: ${issue.title}`, issue.url, '', cut(issue.body.trim() || '(açıklama yok)', MAX_BODY)];
    if (issue.comments.length) lines.push('', 'Son yorumlar:', ...issue.comments.map((c) => `- ${c.author}: ${cut(c.body.trim(), MAX_COMMENT)}`));
    return lines.join('\n');
  });
  return `${String(text).trim()}\n\n${parts.join('\n\n')}\n\nBu issue'yu çöz. Bitince değişikliği ve nasıl doğrulandığını kısaca raporla.`;
}

/**
 * Komutta issue varsa genişletir. Dönüş: { text, refs, errors } — okunamayan issue komutu bozmaz,
 * hata listede döner ve komut olduğu gibi kalır.
 */
export async function expandIssues(text, opts = {}) {
  const refs = issueRefs(text);
  if (!refs.length) return { text, refs: [], errors: [] };
  const got = [];
  const errors = [];
  for (const ref of refs) {
    const issue = await fetchIssue(ref, opts);
    if (issue.ok) got.push({ ref: ref.ref, issue }); else errors.push(`${ref.ref}: ${issue.error}`);
  }
  return { text: got.length ? issueCommand(text, got) : text, refs: got.map((g) => g.ref), errors };
}

/** PR açıklamasına: komuttaki, PR'ın açıldığı depoya ait issue'lar için "Closes #N" satırları. */
export function closingLines(command, remoteUrl) {
  const m = String(remoteUrl ?? '').match(/github\.com[:/]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i);
  return issueRefs(command).map((r) => (m && m[1].toLowerCase() === r.owner.toLowerCase() && m[2].toLowerCase() === r.repo.toLowerCase() ? `Closes #${r.number}` : `Refs ${r.ref}`));
}
