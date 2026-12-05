// Uygulamayı birleştirir: veri yükleme, ayarlar, grafik, çizimler, haberler
import * as store from "./storage.js";
import * as chart from "./chart.js";
import { createDrawings } from "./drawings.js";
import { initPanel } from "./panel.js";
import { initToolbar, refreshToolbar } from "./toolbar.js";
import { initNews, setNewsSymbol } from "./news.js";
import { initScan } from "./scan.js";

const $ = id => document.getElementById(id);
const settings = store.loadSettings();
let D = null, request = 0, custom = false;

function applyTheme(name) {
  document.documentElement.dataset.theme = name;
  $("theme").textContent = name === "dark" ? "☀ Açık tema" : "☾ Koyu tema";
}
applyTheme(store.get("theme", matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"));
$("theme").onclick = () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  store.set("theme", next); applyTheme(next); draw();
};
// Düğme grupları gizli <select> öğelerini yönetir
function segmented(id) {
  const select = $(id), group = document.querySelector(`[data-for="${id}"]`);
  const mark = () => group.querySelectorAll("button").forEach((b, i) => b.classList.toggle("active", i === select.selectedIndex));
  [...select.options].forEach(o => {
    const b = document.createElement("button"); b.type = "button"; b.textContent = o.text; b.dataset.value = o.value;
    b.onclick = () => { select.value = o.value; mark(); select.onchange(); };
    group.append(b);
  });
  mark();
}

const drawings = createDrawings({ onChange: () => drawings && refreshToolbar(drawings) });

const money = x => x.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Gün içi ve günlükte önceki güne, haftalık/aylıkta önceki muma göre değişim
function showQuote() {
  const last = D.c.length - 1, day = t => Math.floor(t / 86400);
  let prev = last - 1;
  if (D.intraday) while (prev >= 0 && day(D.t[prev]) === day(D.t[last])) prev--;
  $("qSymbol").textContent = D.symbol;
  $("qPrice").textContent = money(D.c[last]);
  const box = $("qChange");
  if (prev < 0) { box.textContent = "—"; box.className = ""; $("qBasis").textContent = ""; return; }
  const diff = D.c[last] - D.c[prev], pct = diff / D.c[prev] * 100, sign = diff >= 0 ? "+" : "−";
  box.textContent = `${sign}${money(Math.abs(diff))}  ${sign}%${money(Math.abs(pct))}`;
  box.className = diff >= 0 ? "up" : "down";
  $("qBasis").textContent = D.period === "1wk" ? "haftalık" : D.period === "1mo" ? "aylık" : "günlük";
}

function draw() {
  if (!D) return;
  const errors = chart.render($("charts"), D, settings, custom);
  chart.main.last = D.c.at(-1);
  drawings.attach(chart.main, D, D.symbol);
  showQuote();
  $("msg").textContent = errors.join(" · ");
}
function commit(runCustom) {
  if (runCustom) custom = true;
  if (!store.set("settings", settings)) $("msg").textContent = "Ayarlar kaydedilemedi";
  draw();
}

async function load() {
  const symbol = $("sym").value.trim().toUpperCase(), period = $("per").value, id = ++request;
  $("msg").textContent = "Yükleniyor...";
  setNewsSymbol(symbol);
  try {
    const res = await fetch(`/api?symbol=${encodeURIComponent(symbol)}&period=${period}`), bars = await res.json();
    if (id !== request) return;
    if (!res.ok) throw Error(bars.error);
    if (bars.length < 2) throw Error("Grafik için yeterli veri yok");
    const col = k => bars.map(b => b[k]);
    D = { bars, symbol, t: col("time"), o: col("open"), h: col("high"), l: col("low"), c: col("close"), v: col("volume"),
          title: `${symbol} · ${$("per").selectedOptions[0].text}`, period, intraday: ["5m", "15m", "1h", "2h", "4h"].includes(period) };
    draw();
  } catch (e) {
    if (id === request) $("msg").textContent = `Hata: ${e.message} (ekrandaki grafik önceki sorguya ait olabilir)`;
  }
}

"XU100 XU030 AKBNK ARCLK ASELS BIMAS EKGYO ENKAI EREGL FROTO GARAN GUBRF HEKTS ISCTR KCHOL KRDMD PETKM PGSUS SAHOL SASA SISE TAVHL TCELL THYAO TOASO TTKOM TUPRS VAKBN YKBNK"
  .split(" ").forEach(s => $("list").append(new Option(s)));
initToolbar(() => drawings);
refreshToolbar(drawings);
initPanel(settings, commit);
initNews();
initScan((symbol, period) => {
  $("sym").value = symbol;
  document.querySelector(`[data-for="per"] [data-value="${period}"]`).click();
});
segmented("newsType");
document.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => {
  document.querySelectorAll("[data-tab]").forEach(x => { x.classList.toggle("active", x === b); $(x.dataset.tab).hidden = x !== b; });
});
$("go").onclick = load; $("per").onchange = load; $("sym").onchange = load;
segmented("per");
new ResizeObserver(() => chart.resize($("charts").clientWidth)).observe($("charts"));
if (window.LightweightCharts) load();
else $("msg").textContent = "Grafik kütüphanesi yüklenemedi; internet bağlantısını kontrol edin.";
