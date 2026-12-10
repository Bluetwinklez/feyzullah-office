// Komut satırı: `feyzullah-ofis.exe --quit` çalışan Ofis'i tepsideki "Çıkış" gibi kapatır
// (indirilmiş güncelleme varsa kapanırken kurulur). Lantern gibi araçlar uygulamayı nazikçe
// kapatıp güncellemek için kullanır. Çalışan bir Ofis yoksa hiçbir şey açılmaz.

/** argv → 'quit' (kapat) | 'show' (pencereyi öne getir). */
export function launchAction(argv = []) {
  return argv.some((a) => /^--(quit|exit)$/i.test(String(a))) ? 'quit' : 'show';
}
