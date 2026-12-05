// Çizim araç çubuğu ve seçili nesne ayarları
import { TOOLS } from "./drawings.js";
const $ = id => document.getElementById(id);
let levelsFor = null;

// 24x24 çizgi ikonlar
const ICONS = {
  pan: "M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3",
  select: "M6 3l12 10h-7l-5 6z", support: "M3 18h18M12 4v10M8 10l4 4 4-4", resistance: "M3 6h18M12 20V10M8 14l4-4 4 4",
  zone: "M3 7h18M3 17h18M6 12h2M11 12h2M16 12h2", trend: "M4 19L20 5", info: "M4 20L16 8M18 3v1M18 7v5",
  extended: "M2 22L22 2M8 15v2M16 7v2", hline: "M3 12h18", vline: "M12 3v18", ray: "M7 12h14M5 10v4M3 12h4",
  channel: "M3 15L17 3M7 21L21 9", fib: "M3 4h18M3 9h18M3 13h18M3 20h18",
};
const SHORT = { zone: "Bölge", info: "Bilgi", extended: "Uzatılmış", ray: "Işın", channel: "Kanal" };

export function initToolbar(getDrawings) {
  const bar = $("tools");
  [["pan", "Gez"], ["select", "Seç"], ...Object.entries(TOOLS).map(([k, [text]]) => [k, SHORT[k] || text])].forEach(([name, text]) => {
    const b = document.createElement("button"); b.dataset.tool = name; b.title = TOOLS[name]?.[0] || text;
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg><span>${text}</span>`;
    b.onclick = () => getDrawings().setTool(name); bar.append(b);
  });
  const d = () => getDrawings();
  const bind = (id, key, read) => { $(id).oninput = () => d().update({ [key]: read($(id)) }); };
  bind("dColor", "color", e => e.value); bind("dWidth", "width", e => Number(e.value));
  bind("dDashed", "dashed", e => e.checked); bind("dFill", "fill", e => e.value);
  bind("dFillOn", "fillOn", e => e.checked); bind("dOpacity", "opacity", e => Number(e.value));
  bind("dNote", "note", e => e.value);
  $("dLevels").onclick = () => { $("levels").hidden = !$("levels").hidden; };
  $("dHide").onclick = () => d().update({ hidden: !d().selected?.hidden });
  $("dDelete").onclick = () => d().remove();
  $("dList").onchange = () => { if ($("dList").value) d().select($("dList").value); };
  $("hideAll").onclick = () => d().toggleAll();
  $("clearAll").onclick = () => { if (confirm("Bu hissedeki tüm çizimler silinsin mi?")) d().clear(); };
  document.addEventListener("keydown", e => {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.key === "Escape") d().cancel();
    if ((e.key === "Delete" || e.key === "Backspace") && d().selected) d().remove();
  });
}

export function refreshToolbar(drawings) {
  document.querySelectorAll("#tools button").forEach(b => b.classList.toggle("active", b.dataset.tool === drawings.tool));
  const s = drawings.selected;
  $("props").classList.toggle("off", !s);
  $("props").querySelectorAll("input,button").forEach(e => e.disabled = !s);
  if (s) {
    const values = { dColor: s.color, dWidth: s.width, dFill: s.fill, dOpacity: s.opacity };
    for (const [id, value] of Object.entries(values)) $(id).value = value;
    if (document.activeElement !== $("dNote")) $("dNote").value = s.note;
    $("dDashed").checked = s.dashed; $("dFillOn").checked = s.fillOn;
    $("dHide").textContent = s.hidden ? "Göster" : "Gizle";
  }
  refreshLevels(drawings);
  const list = $("dList"); list.textContent = "";
  list.append(new Option(`Çizimler (${drawings.items.length})`, ""));
  drawings.items.forEach((x, i) => list.append(new Option(`${i + 1}. ${TOOLS[x.type][0]}${x.hidden ? " (gizli)" : ""}`, x.id)));
  list.value = s?.id ?? "";
  $("hideAll").textContent = drawings.allHidden ? "Çizimleri göster" : "Çizimleri gizle";
  const need = TOOLS[drawings.tool]?.[1];
  $("hint").textContent = need ? `Grafikte ${need} nokta seçin (Esc: iptal)` : "";
}

// Fibonacci seviye penceresi yalnızca seçim değişince yeniden kurulur (renk seçici kapanmasın)
function refreshLevels(drawings) {
  const s = drawings.selected, fib = s?.type === "fib", box = $("levels");
  $("dLevels").hidden = !fib;
  document.querySelector("#props .fillColor").hidden = fib;
  if (!fib) { box.hidden = true; box.textContent = ""; levelsFor = null; return; }
  if (levelsFor === s.id) return;
  levelsFor = s.id; box.textContent = "";
  const make = (type, checked, text) => {
    const label = document.createElement("label"), e = document.createElement("input");
    e.type = type; e.checked = checked; label.append(e, text); return [label, e];
  };
  const change = (index, patch) => {
    const current = drawings.selected;
    drawings.update({ levels: current.levels.map((l, i) => i === index ? { ...l, ...patch } : l) });
  };
  s.levels.forEach((level, i) => {
    const row = document.createElement("div"); row.className = "level"; row.dataset.level = level.v;
    const [label, on] = make("checkbox", level.on, `%${+(level.v * 100).toFixed(1)}` + (level.v === 1.618 ? " (uzatma)" : ""));
    on.onchange = () => change(i, { on: on.checked });
    const color = document.createElement("input"); color.type = "color"; color.value = level.color; color.title = "Seviye rengi";
    color.oninput = () => change(i, { color: color.value });
    row.append(label, color); box.append(row);
  });
  const [label, extend] = make("checkbox", s.extendRight, "Sağa uzat");
  extend.onchange = () => drawings.update({ extendRight: extend.checked });
  box.append(label);
}
