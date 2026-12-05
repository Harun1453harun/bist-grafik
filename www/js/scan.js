// Tarama sekmesi: sunucudaki taramayı başlatır, ilerlemeyi sorar, sinyal verenleri listeler
const $ = id => document.getElementById(id);
const FILTERS = [["strong", "Güçlü AL"], ["daily", "Günlük"], ["intra", "15 dk"], ["all", "Tümü"]];
let data = null, filter = "strong", timer = null, pick = () => {};

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const money = x => x.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const keep = { strong: r => r.strong, daily: r => r.daily?.signal, intra: r => r.intra?.signal, all: () => true };

async function poll() {
  clearTimeout(timer);
  try {
    const res = await fetch("/api/scan");
    data = await res.json();
    render();
    if (data.running) timer = setTimeout(poll, 1000);
  } catch (e) {
    $("scanStatus").textContent = "Tarama sunucusuna ulaşılamadı: " + e.message;
    $("scanStart").disabled = false;
  }
}

async function start() {
  $("scanStart").disabled = true;
  try { await fetch("/api/scan?start=1"); } catch (e) { /* poll hatayı gösterir */ }
  poll();
}

function status() {
  const box = $("scanStatus"); box.textContent = "";
  if (!data || (!data.running && !data.finished)) {
    box.append(el("p", "", "BIST 100'deki hisseler günlük ve 15 dakikalık kurallara göre taranır. Başlatmak için düğmeye basın."));
    return;
  }
  if (data.running) {
    const bar = el("progress"); bar.max = data.total; bar.value = data.done;
    box.append(bar, el("p", "", `Taranıyor: ${data.done}/${data.total}`));
    return;
  }
  const when = new Date(data.finished * 1000).toLocaleTimeString("tr-TR");
  const last = data.results.map(r => r.intra?.last).filter(Boolean).sort().at(-1);
  const strong = data.results.filter(keep.strong).length;
  box.append(el("p", "", `Tamamlandı ${when} · ${data.results.length} hisse çözümlendi · ${strong} Güçlü AL`));
  if (last) box.append(el("p", "", `15 dk verinin son mumu: ${last} (Yahoo verisi gecikmeli olabilir)`));
  if (!data.results.length) box.append(el("p", "warn", "Veri alınamadı: internet bağlantısını kontrol edip tekrar deneyin."));
  else if (data.errors) box.append(el("p", "warn", `${data.errors} hissede veri eksik; sonuçlar kısmi olabilir.`));
}

function render() {
  status();
  $("scanStart").disabled = !!data?.running;
  $("scanStart").textContent = data?.finished ? "Yeniden tara" : "Taramayı başlat";
  const list = $("scanList"); list.textContent = "";
  if (!data || (!data.finished && !data.results.length)) return;
  document.querySelectorAll("#scanFilter button").forEach(b => {
    const n = data.results.filter(keep[b.dataset.f]).length;
    b.classList.toggle("active", b.dataset.f === filter); b.textContent = `${b.dataset.t} ${n}`;
  });
  const rows = data.results.filter(keep[filter]);
  if (!rows.length && !data.running) list.append(el("p", "state", "Bu filtrede koşulları sağlayan hisse yok."));
  for (const r of rows) {
    const row = el("div", r.strong ? "scanrow strong" : "scanrow");
    const name = el("b", "", (r.strong ? "⭐ " : "") + r.symbol); name.onclick = () => pick(r.symbol, r.daily ? "1d" : "15m");
    const price = el("span", "px", money(r.price));
    const ch = el("span", r.change >= 0 ? "px up" : "px down", r.change == null ? "" : `${r.change >= 0 ? "+" : ""}${money(r.change)}%`);
    const tags = el("div", "tags");
    const tag = (text, ok, period) => { const b = el("button", ok ? "tag on" : "tag off", text); b.onclick = () => pick(r.symbol, period); tags.append(b); };
    if (r.daily) tag(`Günlük ${r.daily.signal ? "✔" : "✘"}`, r.daily.signal, "1d");
    if (r.intra) tag(`15dk ${r.intra.signal ? "✔" : "✘"} · VWAP ${r.intra.vwapDiff >= 0 ? "+" : ""}${money(r.intra.vwapDiff)}%`, r.intra.signal, "15m");
    row.append(name, price, ch, tags); list.append(row);
  }
}

export function initScan(onPick) {
  pick = onPick;
  FILTERS.forEach(([f, t]) => {
    const b = el("button", "", t); b.type = "button"; b.dataset.f = f; b.dataset.t = t;
    b.onclick = () => { filter = f; render(); }; $("scanFilter").append(b);
  });
  $("scanStart").onclick = start;
  poll();  // sunucuda süren/biten bir tarama varsa onu göster
}
