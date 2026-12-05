// Haber paneli
const $ = id => document.getElementById(id);
let current = "XU100", request = 0;

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

function card(item) {
  const box = el("article", item.sample ? "card sample" : "card");
  const head = el("div", "meta");
  head.append(el("span", "badge " + item.type, item.type === "kap" ? "KAP" : "Medya"), el("span", "ticker", item.symbol));
  box.append(head, el("h4", "", item.title));
  const when = item.time ? new Date(item.time * 1000).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" }) : "tarih yok";
  box.append(el("small", "", `${item.source} · ${when}`));
  if (/^https?:\/\//.test(item.url)) {
    const a = el("a", "", item.sample ? "KAP sitesini aç" : "Habere git"); a.href = item.url; a.target = "_blank"; a.rel = "noopener noreferrer";
    box.append(a);
  }
  return box;
}

export async function loadNews() {
  const id = ++request, filter = $("newsSymbol").value;
  const symbol = filter === "secili" ? current : filter;
  const list = $("newsList"), status = $("newsStatus");
  list.textContent = ""; status.textContent = "Haberler yükleniyor...";
  try {
    const res = await fetch(`/api/news?symbol=${encodeURIComponent(symbol)}&type=${$("newsType").value}`), data = await res.json();
    if (id !== request) return;
    if (!res.ok) throw Error(data.error);
    status.textContent = "";
    data.status.forEach(s => status.append(el("p", "state " + s.state, s.message)));
    data.items.forEach(item => list.append(card(item)));
    if (!data.items.length) list.append(el("p", "", "Gösterilecek haber yok."));
  } catch (e) {
    if (id === request) status.textContent = "Haber alınamadı: " + e.message;
  }
}

export function initNews() {
  const select = $("newsSymbol");
  [["secili", "Grafikteki hisse"], ["POPULER", "Popüler hisseler"],
   ...["THYAO", "ASELS", "GARAN", "AKBNK", "EREGL", "KCHOL", "BIMAS", "TUPRS"].map(s => [s, s])]
    .forEach(([value, text]) => select.append(new Option(text, value)));
  select.onchange = loadNews; $("newsType").onchange = loadNews; $("newsRefresh").onclick = loadNews;
}
export function setNewsSymbol(symbol) { current = symbol; if ($("newsSymbol").value === "secili") loadNews(); }
