// Mum grafiği, indikatör katmanları ve alt paneller (Lightweight Charts 4.2)
import { IND, MA, SOURCES, macd, hap, sma, ema, rsi } from "./indicators.js";
const HAP = { blue: "#2f7bff", green: "#2fb36d", orange: "#ffa726", red: "#ef5350" };
const HAP_TEXT = { blue: "Giriş", green: "Güçlü momentum", orange: "Momentum zayıflıyor", red: "Çıkış" };
import { COLORS } from "./storage.js";

let charts = [];
export let main = null;   // { chart, candles, el }

export function validArgs(name, text) {
  const def = IND[name][0], args = text ? text.split(",").map(Number) : [];
  const decimalOk = j => name === "Parabolic SAR" || (j === 1 && ["Bollinger", "Keltner", "SuperTrend"].includes(name));
  const ok = args.length === (def ? def.split(",").length : 0) && args.every((x, j) => x > 0 && (decimalOk(j) || Number.isInteger(x)));
  return ok ? args : null;
}

export function render(root, D, settings, runCustom) {
  const errors = [];
  const sameData = main && main.key === D.title;
  const range = sameData ? main.chart.timeScale().getVisibleLogicalRange() : null;
  charts.forEach(c => c.remove()); charts = []; root.textContent = "";

  const points = a => a.map((v, i) => Number.isFinite(v) ? { time: D.t[i], value: v } : { time: D.t[i] });
  const css = getComputedStyle(document.documentElement), theme = name => css.getPropertyValue(name).trim();
  function pane(title, height) {
    const el = document.createElement("div"); el.className = "pane";
    const label = document.createElement("b"); label.textContent = title; el.append(label); root.append(el);
    const chart = LightweightCharts.createChart(el, {
      width: root.clientWidth, height,
      layout: { background: { color: theme("--surface") }, textColor: theme("--muted"), fontFamily: "ui-monospace, Consolas, monospace", fontSize: 11 },
      grid: { vertLines: { color: theme("--grid") }, horzLines: { color: theme("--grid") } },
      rightPriceScale: { minimumWidth: 80, borderColor: theme("--line") }, timeScale: { timeVisible: D.intraday, borderColor: theme("--line") },
    });
    charts.push(chart);
    return { chart, el, label };
  }
  const line = (chart, values, color, width = 1) => {
    const s = chart.addLineSeries({ color, lineWidth: width, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
    s.setData(points(values)); return s;
  };

  const top = pane(D.title, Math.max(360, Math.min(640, window.innerHeight - 280)));
  const legend = document.createElement("div"); legend.className = "legend"; top.el.append(legend);
  for (const m of settings.mas.filter(m => m.visible)) {
    const chip = document.createElement("span"); chip.textContent = `${m.type} ${m.period}`; chip.style.borderColor = m.color; legend.append(chip);
  }
  const candles = top.chart.addCandlestickSeries();
  candles.setData(D.bars);
  main = { chart: top.chart, el: top.el, candles, key: D.title };

  const vol = settings.volume;
  if (vol.on) {
    const series = top.chart.addHistogramSeries({ priceScaleId: "vol", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false });
    top.chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    series.setData(D.v.map((value, i) => {
      // Yön tahmini mum rengine göredir; gerçek alış/satış hacmi değildir.
      const rising = vol.mode === "onceki" ? i === 0 || D.c[i] >= D.c[i - 1] : D.c[i] >= D.o[i];
      return { time: D.t[i], value, color: (vol.mode === "tek" ? vol.single : rising ? vol.up : vol.down) + "99" };
    }));
  }

  for (const m of settings.mas) {
    if (!m.visible) continue;
    if (!Number.isInteger(m.period) || m.period < 1) { errors.push(`${m.type}: periyot hatalı`); continue; }
    line(top.chart, MA[m.type](SOURCES[m.source][1](D), m.period), m.color, m.width);
  }

  let color = 0;
  for (const [name, text] of Object.entries(settings.others)) {
    if (!IND[name]) continue;
    const [, separate, calc] = IND[name], args = validArgs(name, text);
    if (!args) { errors.push(`${name}: parametre hatalı`); continue; }
    const target = separate ? pane(`${name} ${text}`, 150).chart : top.chart;
    calc(D, ...args).forEach((a, i) => line(target, a, COLORS[(separate ? i : color++) % COLORS.length]));
  }

  const m = settings.macd;
  if (m.on) {
    if (![m.fast, m.slow, m.signal].every(x => Number.isInteger(x) && x > 0)) errors.push("Hap MACD: parametre hatalı");
    else if (m.mode === "dot") {
      const out = hap(SOURCES[m.source][1](D), m.fast, m.slow, m.signal);
      const p = pane(`HaP MACD ${m.fast},${m.slow},${m.signal} · ${HAP_TEXT[out.dots.at(-1)] || "Pasif"}`, m.compact ? 150 : 200);
      const macdLine = line(p.chart, out.line, theme("--muted"), 1);
      line(p.chart, out.signal, m.sig);
      macdLine.createPriceLine({ price: 0, color: theme("--line"), lineStyle: 2, lineWidth: 1, axisLabelVisible: false });
      // Noktalar MACD çizgisinin üzerine konur
      macdLine.setMarkers(out.dots.map((c, i) => c && { time: D.t[i], position: "inBar", shape: "circle", color: HAP[c], size: 0.7 }).filter(Boolean));
    } else {
      const out = macd(SOURCES[m.source][1](D), m.fast, m.slow, m.signal);
      const last = out.hist.at(-1);
      const state = last === null ? "" : last >= 0 ? " · MACD sinyalin üstünde" : " · MACD sinyalin altında";
      const p = pane(`Hap MACD ${m.fast},${m.slow},${m.signal}${state}`, m.compact ? 95 : 170);
      const hist = p.chart.addHistogramSeries({ priceLineVisible: false, lastValueVisible: !m.compact });
      hist.setData(out.hist.map((v, i) => {
        if (v === null) return { time: D.t[i] };
        const growing = i > 0 && out.hist[i - 1] !== null && Math.abs(v) >= Math.abs(out.hist[i - 1]);
        return { time: D.t[i], value: v, color: (v >= 0 ? m.up : m.down) + (growing ? "" : "77") };
      }));
      line(p.chart, out.line, m.line); line(p.chart, out.signal, m.sig);
      if (m.compact) p.chart.applyOptions({ grid: { vertLines: { visible: false }, horzLines: { visible: false } } });
    }
  }

  if (runCustom && settings.code.trim()) {
    try {
      const a = new Function("c", "o", "h", "l", "v", "sma", "ema", "rsi", settings.code)(D.c, D.o, D.h, D.l, D.v, sma, ema, rsi);
      if (!Array.isArray(a) || a.length !== D.c.length) throw Error("mum sayısı kadar elemanlı dizi döndürmeli");
      line(pane("Kendi indikatörün", 150).chart, a, COLORS[1]);
    } catch (e) { errors.push("Formül hatası: " + e.message); }
  }

  // Panellerin zaman eksenini birlikte kaydır
  charts.forEach(src => src.timeScale().subscribeVisibleLogicalRangeChange(r => {
    if (!r) return;
    charts.forEach(t => {
      if (t === src) return;
      const q = t.timeScale().getVisibleLogicalRange();
      if (!q || Math.abs(q.from - r.from) > 0.01 || Math.abs(q.to - r.to) > 0.01) t.timeScale().setVisibleLogicalRange(r);
    });
  }));
  top.chart.timeScale().setVisibleLogicalRange(range || { from: D.c.length - 150, to: D.c.length + 8 });
  return errors;
}

export function resize(width) { charts.forEach(c => c.applyOptions({ width })); }
