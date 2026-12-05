// Çizim katmanı: grafiğin üstünde bir canvas. Noktalar {t: zaman, p: fiyat} olarak saklanır.
import { timeToIndex, indexToTime, distToSegment, extend, infoText, fibPrice, defaultFibLevels } from "./geometry.js";
import * as store from "./storage.js";

// ad: [etiket, gereken tıklama sayısı, varsayılan renk]
export const TOOLS = {
  support: ["Destek", 1, "#26a69a"], resistance: ["Direnç", 1, "#ef5350"], zone: ["D/D Bölgesi", 2, "#f2b84b"],
  trend: ["Trend", 2, "#4ea1ff"], info: ["Bilgi Çizgisi", 2, "#c77dff"], extended: ["Uzatılmış", 2, "#4fd1a5"],
  hline: ["Yatay", 1, "#7c8da6"], vline: ["Dikey", 1, "#aab4c0"], ray: ["Yatay Işın", 1, "#e8e86a"],
  channel: ["Paralel Kanal", 3, "#4ea1ff"],
  fib: ["Fibonacci", 2, "#8b95a7"],
};

export function createDrawings({ onChange }) {
  let symbol = "", items = [], selected = null, tool = "pan", pending = [], hover = null, drag = null;
  let canvas = null, view = null, times = [], lastKey = "", dirty = true, allHidden = store.get("hideAll", false);

  const find = () => items.find(d => d.id === selected) || null;
  const save = () => { if (symbol) store.set("draw." + symbol, items); dirty = true; };
  const changed = () => { save(); onChange(); };

  function attach(main, data, sym) {
    if (sym !== symbol) { symbol = sym; items = store.get("draw." + sym, []); selected = null; }
    pending = []; drag = null; view = main; times = data.t;
    canvas = document.createElement("canvas"); canvas.className = "overlay"; main.el.append(canvas);
    canvas.onpointerdown = down; canvas.onpointermove = move; canvas.onpointerup = up; canvas.onpointercancel = up;
    setTool(tool); dirty = true;
  }

  function size() {
    const width = view.chart.timeScale().width(), height = view.el.clientHeight - view.chart.timeScale().height();
    return { width, height };
  }
  function xOf(t) {
    const ts = view.chart.timeScale(), base = times.length - 1;
    const a = ts.logicalToCoordinate(base), b = ts.logicalToCoordinate(base - 1);
    return a === null || b === null ? null : a + (timeToIndex(times, t) - base) * (a - b);
  }
  const yOf = p => view.candles.priceToCoordinate(p);
  const toXY = pt => ({ x: xOf(pt.t), y: yOf(pt.p) });
  function toPoint(xy) {
    const ts = view.chart.timeScale(), base = times.length - 1;
    const a = ts.logicalToCoordinate(base), b = ts.logicalToCoordinate(base - 1), p = view.candles.coordinateToPrice(xy.y);
    if (a === null || b === null || p === null) return null;
    return { t: indexToTime(times, base + (xy.x - a) / (a - b)), p };
  }

  // Bir çizimin ekran şekli: parçalar, dolgu çokgeni, tutamaçlar
  function shape(d) {
    const { width, height } = size(), pts = d.points.map(toXY);
    if (pts.some(q => q.x === null || q.y === null)) return null;
    const [a, b, c] = pts, out = { segments: [], fill: null, handles: pts, label: null };
    const horizontal = (y, from = 0) => [{ x: from, y }, { x: Math.max(width, from), y }];
    switch (d.type) {
      case "support": case "resistance": case "hline":
        out.segments.push(horizontal(a.y)); out.handles = [{ x: Math.min(Math.max(a.x, 20), width - 20), y: a.y }];
        out.label = { x: 6, y: a.y - 5, text: `${d.type === "hline" ? "" : TOOLS[d.type][0] + " "}${d.points[0].p.toFixed(2)}${d.note ? " · " + d.note : ""}` };
        break;
      case "ray": out.segments.push(horizontal(a.y, a.x)); break;
      case "vline": out.segments.push([{ x: a.x, y: 0 }, { x: a.x, y: height }]); out.handles = [{ x: a.x, y: Math.min(Math.max(a.y, 20), height - 20) }]; break;
      case "zone": if (b) {
        out.segments.push(horizontal(a.y), horizontal(b.y));
        out.fill = [{ x: 0, y: a.y }, { x: width, y: a.y }, { x: width, y: b.y }, { x: 0, y: b.y }];
      } break;
      case "trend": if (b) out.segments.push([a, b]); break;
      case "info": if (b) {
        out.segments.push([a, b]);
        const [p1, p2] = d.points;
        out.label = { x: (a.x + b.x) / 2 + 8, y: (a.y + b.y) / 2 - 8, text: infoText(p1.p, p2.p, timeToIndex(times, p1.t), timeToIndex(times, p2.t), d.note) };
      } break;
      case "extended": if (b) out.segments.push(extend(a, b, width, height)); break;
      case "fib": if (b) {
        const from = Math.min(a.x, b.x), to = d.extendRight ? Math.max(width, a.x, b.x) : Math.max(a.x, b.x);
        const rows = d.levels.filter(l => l.on).sort((x, y) => x.v - y.v).map(l => {
          const price = fibPrice(d.points[0].p, d.points[1].p, l.v);
          return { ...l, price, y: yOf(price) };
        }).filter(l => l.y !== null);
        out.fib = { rows, from, to, width };
        out.segments.push([a, b], ...rows.map(l => [{ x: from, y: l.y }, { x: to, y: l.y }]));
      } break;
      case "channel": if (b) {
        out.segments.push([a, b]);
        if (c) {
          // Üçüncü nokta, paralel çizginin dikey uzaklığını belirler
          const dx = b.x - a.x, base = Math.abs(dx) < 0.5 ? a.y : a.y + (b.y - a.y) * (c.x - a.x) / dx, off = c.y - base;
          const a2 = { x: a.x, y: a.y + off }, b2 = { x: b.x, y: b.y + off };
          out.segments.push([a2, b2]); out.fill = [a, b, b2, a2];
        }
      } break;
    }
    if (!out.label && d.note) out.label = { x: a.x + 8, y: a.y - 8, text: d.note };
    return out;
  }

  function paint(ctx, d, isSelected) {
    const s = shape(d);
    if (!s) return;
    if (s.fib) return paintFib(ctx, d, s, isSelected);
    if (s.fill && d.fillOn) {
      ctx.globalAlpha = d.opacity; ctx.fillStyle = d.fill; ctx.beginPath();
      s.fill.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y));
      ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = d.color; ctx.lineWidth = d.width; ctx.setLineDash(d.dashed ? [7, 5] : []);
    for (const [a, b] of s.segments) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    ctx.setLineDash([]);
    if (s.label) { ctx.fillStyle = d.color; ctx.font = "12px system-ui"; ctx.fillText(s.label.text, s.label.x, s.label.y); }
    if (isSelected) paintHandles(ctx, d, s);
  }

  function paintHandles(ctx, d, s) {
    ctx.strokeStyle = d.color; ctx.setLineDash([]);
    for (const q of s.handles) {
      ctx.beginPath(); ctx.arc(q.x, q.y, 5, 0, 2 * Math.PI); ctx.fillStyle = "#fff"; ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
    }
  }

  function paintFib(ctx, d, s, isSelected) {
    const { rows, from, to, width } = s.fib, [a, b] = s.handles;
    const css = getComputedStyle(document.documentElement);
    if (d.fillOn) for (let i = 1; i < rows.length; i++) {
      ctx.globalAlpha = d.opacity; ctx.fillStyle = rows[i].color;
      ctx.fillRect(from, rows[i - 1].y, to - from, rows[i].y - rows[i - 1].y);
    }
    ctx.globalAlpha = 1; ctx.lineWidth = 1; ctx.strokeStyle = d.color; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.lineWidth = d.width; ctx.setLineDash(d.dashed ? [7, 5] : []);
    for (const l of rows) { ctx.strokeStyle = l.color; ctx.beginPath(); ctx.moveTo(from, l.y); ctx.lineTo(to, l.y); ctx.stroke(); }
    ctx.setLineDash([]); ctx.font = "11px ui-monospace, Consolas, monospace"; ctx.textBaseline = "middle";
    // Etiketler (yüzde ve fiyat): yer varsa çizimin solunda; üst üste binenler yana kaydırılır
    const placed = [];
    for (const l of rows) {
      const text = `%${+(l.v * 100).toFixed(1)}  ${l.price.toFixed(2)}`, w = ctx.measureText(text).width + 12;
      let x = from - w - 4 >= 0 ? from - w - 4 : from + 4;
      while (placed.some(r => Math.abs(r.y - l.y) < 16 && x < r.x + r.w && x + w > r.x) && x + w * 2 < width) x += w + 4;
      placed.push({ x, y: l.y, w });
      ctx.fillStyle = css.getPropertyValue("--surface"); ctx.fillRect(x, l.y - 8, w, 16);
      ctx.fillStyle = l.color; ctx.fillRect(x, l.y - 8, 3, 16);
      ctx.fillStyle = css.getPropertyValue("--text"); ctx.fillText(text, x + 7, l.y);
    }
    ctx.textBaseline = "alphabetic";
    if (d.note) { ctx.fillStyle = css.getPropertyValue("--text"); ctx.fillText(d.note, a.x + 8, a.y - 10); }
    if (isSelected) paintHandles(ctx, d, s);
  }

  function makeDrawing(type, points) {
    const color = TOOLS[type][2];
    const d = { id: store.uid(), type, points, color, width: 2, dashed: false, fill: color, fillOn: true, opacity: 0.15, note: "", hidden: false };
    if (type === "fib") Object.assign(d, { width: 1, opacity: 0.1, levels: defaultFibLevels(), extendRight: false });
    return d;
  }

  // Fiyat/zaman ölçeği değişince yeniden çizmek için her karede ucuz bir kontrol
  function frame() {
    requestAnimationFrame(frame);
    if (!canvas?.isConnected || times.length < 2) return;
    const { width, height } = size(), ts = view.chart.timeScale(), r = ts.getVisibleLogicalRange();
    const key = [document.documentElement.dataset.theme, width, height, r?.from, r?.to, yOf(view.last ?? 1), view.candles.coordinateToPrice(0), view.candles.coordinateToPrice(height)].join();
    if (!dirty && key === lastKey) return;
    lastKey = key; dirty = false;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = width * ratio; canvas.height = height * ratio;
    canvas.style.width = width + "px"; canvas.style.height = height + "px";
    const ctx = canvas.getContext("2d"); ctx.scale(ratio, ratio);
    if (allHidden) return;
    items.filter(d => !d.hidden).forEach(d => paint(ctx, d, d.id === selected));
    if (pending.length && hover) paint(ctx, makeDrawing(tool, [...pending, hover]), true);
  }
  requestAnimationFrame(frame);

  const position = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

  function hit(xy) {
    const tolerance = 10;
    // Seçili nesnenin tutamaçları önceliklidir
    const ordered = [...items].reverse().sort((a, b) => (b.id === selected) - (a.id === selected));
    for (const d of ordered) {
      if (d.hidden) continue;
      const s = shape(d);
      if (!s) continue;
      const handle = s.handles.findIndex(q => Math.hypot(q.x - xy.x, q.y - xy.y) <= tolerance);
      if (handle >= 0) return { d, handle };
      if (s.segments.some(([a, b]) => distToSegment(xy, a, b) <= tolerance)) return { d, handle: null };
    }
    return null;
  }

  function down(e) {
    e.preventDefault();
    const xy = position(e), point = toPoint(xy);
    if (!point || allHidden) return;
    if (TOOLS[tool]) {
      pending.push(point); hover = point;
      if (pending.length === TOOLS[tool][1]) {
        const d = makeDrawing(tool, pending);
        items.push(d); selected = d.id; pending = []; setTool("select"); changed();
      }
      dirty = true;
      return;
    }
    const found = hit(xy);
    selected = found?.d.id ?? null;
    if (found) {
      drag = { d: found.d, handle: found.handle, start: { x: e.clientX, y: e.clientY }, origin: found.d.points.map(toXY) };
      canvas.setPointerCapture(e.pointerId);
    }
    dirty = true; onChange();
  }

  function move(e) {
    const xy = position(e);
    if (pending.length) { hover = toPoint(xy); dirty = true; return; }
    if (!drag) return;
    // Ekran farkı kullanılır: ayar satırı açılıp grafik kaysa da çizim sıçramaz
    const dx = e.clientX - drag.start.x, dy = e.clientY - drag.start.y, { d, handle, origin } = drag;
    if (handle !== null && d.points.length > 1) {
      const p = toPoint({ x: origin[handle].x + dx, y: origin[handle].y + dy }); if (p) d.points[handle] = p;
    } else {
      const moved = origin.map(q => toPoint({ x: q.x + dx, y: q.y + dy }));
      if (moved.every(Boolean)) d.points = moved;
    }
    dirty = true;
  }

  function up() { if (drag) { drag = null; changed(); } }

  function setTool(name) {
    tool = name; pending = []; hover = null; dirty = true;
    // "pan" modunda olaylar grafiğe geçer; diğer modlarda çizim katmanı yakalar
    if (canvas) { canvas.style.pointerEvents = name === "pan" ? "none" : "auto"; canvas.style.cursor = TOOLS[name] ? "crosshair" : "default"; }
    if (name === "pan") selected = null;
    onChange();
  }

  return {
    attach, setTool,
    get tool() { return tool; }, get selected() { return find(); }, get items() { return items; }, get allHidden() { return allHidden; },
    select(id) { setTool("select"); selected = id; dirty = true; onChange(); },
    update(patch) { const d = find(); if (d) { Object.assign(d, patch); changed(); } },
    remove() { items = items.filter(d => d.id !== selected); selected = null; changed(); },
    clear() { items = []; selected = null; pending = []; changed(); },
    toggleAll() { allHidden = !allHidden; store.set("hideAll", allHidden); dirty = true; onChange(); },
    cancel() { pending = []; hover = null; dirty = true; },
  };
}
