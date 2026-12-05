// Sol panel: ortalamalar, hacim, Hap MACD, diğer indikatörler, kendi formülün
import { IND, MA, SOURCES } from "./indicators.js";
import { COLORS, uid } from "./storage.js";

const $ = id => document.getElementById(id);
function input(type, value, onchange, title) {
  const e = document.createElement("input"); e.type = type; e.title = title || "";
  if (type === "checkbox") e.checked = value; else e.value = value;
  e.onchange = () => onchange(type === "checkbox" ? e.checked : type === "number" ? Number(e.value) : e.value);
  return e;
}
function select(options, value, onchange) {
  const e = document.createElement("select");
  options.forEach(([v, text]) => e.append(new Option(text, v)));
  e.value = value; e.onchange = () => onchange(e.value); return e;
}
function row(parent, ...children) {
  const r = document.createElement("div"); r.className = "row"; r.append(...children); parent.append(r); return r;
}
function labeled(text, control) { const l = document.createElement("label"); l.append(text, control); return l; }

export function initPanel(settings, commit) {
  const sources = Object.entries(SOURCES).map(([k, [text]]) => [k, text]);
  const set = (obj, key) => value => { obj[key] = value; commit(); };

  function drawMAs() {
    const box = $("maList"); box.textContent = "";
    for (const m of settings.mas) {
      const del = document.createElement("button"); del.textContent = "✕"; del.title = "Kaldır";
      del.onclick = () => { settings.mas = settings.mas.filter(x => x !== m); drawMAs(); commit(); };
      const period = input("number", m.period, set(m, "period"), "Periyot"); period.min = 1;
      row(box, input("checkbox", m.visible, set(m, "visible"), "Göster"),
          select(Object.keys(MA).map(k => [k, k]), m.type, set(m, "type")), period,
          select(sources, m.source, set(m, "source")), input("color", m.color, set(m, "color"), "Renk"),
          select([1, 2, 3, 4].map(w => [w, w + " px"]), m.width, v => set(m, "width")(Number(v))), del);
    }
  }
  $("addMa").onclick = () => {
    settings.mas.push({ id: uid(), type: "EMA", period: 50, source: "close", color: COLORS[settings.mas.length % COLORS.length], width: 1, visible: true });
    drawMAs(); commit();
  };
  drawMAs();

  const vol = settings.volume, v = $("volume");
  row(v, labeled("Göster ", input("checkbox", vol.on, set(vol, "on"))),
      select([["mum", "Mum yönü"], ["onceki", "Önceki kapanışa göre"], ["tek", "Tek renk"]], vol.mode, set(vol, "mode")));
  row(v, labeled("Yükseliş", input("color", vol.up, set(vol, "up"))), labeled("Düşüş", input("color", vol.down, set(vol, "down"))),
      labeled("Tek", input("color", vol.single, set(vol, "single"))));

  const m = settings.macd, box = $("macd");
  row(box, labeled("Göster ", input("checkbox", m.on, set(m, "on"))), labeled("Hap (kompakt) ", input("checkbox", m.compact, set(m, "compact"))));
  row(box, labeled("Görünüm ", select([["dot", "Noktalı (HaP)"], ["hist", "Histogram"]], m.mode, set(m, "mode"))));
  row(box, labeled("Hızlı", input("number", m.fast, set(m, "fast"))), labeled("Yavaş", input("number", m.slow, set(m, "slow"))),
      labeled("Sinyal", input("number", m.signal, set(m, "signal"))), select(sources, m.source, set(m, "source")));
  row(box, labeled("MACD", input("color", m.line, set(m, "line"))), labeled("Sinyal", input("color", m.sig, set(m, "sig"))),
      labeled("Hist +", input("color", m.up, set(m, "up"))), labeled("Hist −", input("color", m.down, set(m, "down"))));

  for (const [name, [def]] of Object.entries(IND)) {
    const par = input("text", settings.others[name] ?? def, value => { if (name in settings.others) { settings.others[name] = value; commit(); } });
    par.hidden = !def;
    const box2 = input("checkbox", name in settings.others, on => { if (on) settings.others[name] = par.value; else delete settings.others[name]; commit(); });
    const l = document.createElement("label"); l.append(box2, name);
    row($("others"), l, par);
  }

  $("code").value = settings.code;
  $("run").onclick = () => { settings.code = $("code").value; commit(true); };
}
