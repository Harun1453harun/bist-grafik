// Telefon uygulaması: bilgisayardaki Python sunucusunun yerine geçer (aynı /api uçları).
// Dış istekler Capacitor'un yerel HTTP katmanıyla yapılır; tarayıcı CORS engeli olmaz.
(() => {
  const realFetch = window.fetch.bind(window);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const PERIODS = { "5m": ["5m", "60d"], "15m": ["15m", "60d"], "1h": ["60m", "730d"], "2h": ["60m", "730d"], "4h": ["60m", "730d"],
                    "1d": ["1d", "5y"], "1wk": ["1wk", "10y"], "1mo": ["1mo", "max"] };
  const GROUP = { "2h": 2, "4h": 4 };
  const BIST100 = `AEFES AKBNK AKSA AKSEN ALARK ALFAS ARCLK ASELS ASTOR BIMAS BRSAN BRYAT BTCIM CCOLA CIMSA CWENE DOAS DOHOL ECILC EGEEN EKGYO ENERY ENJSA ENKAI EREGL EUPWR FROTO GARAN GENIL GESAN GUBRF GWIND HALKB HEKTS ISCTR ISGYO ISMEN KCAER KCHOL KONTR KONYA KOZAA KOZAL KRDMD MAVI MGROS MIATK ODAS OTKAR OYAKC PETKM PGSUS REEDR SAHOL SASA SISE SKBNK SMRTG SOKM TABGD TAVHL TCELL THYAO TKFEN TOASO TSKB TTKOM TTRAK TUKAS TUPRS TURSG ULKER VAKBN VESBE VESTL YEOTK YKBNK ZOREN AGHOL ANSGR BERA CANTE EFORC GRTHO KLSER KTLEV MAGEN MPARK PASEU QUAGR SDTTR SELEC TRALT TRENJ TRMET`.split(/\s+/);
  const POPULAR = ["THYAO", "ASELS", "GARAN", "AKBNK", "EREGL", "KCHOL", "BIMAS", "TUPRS"];

  const cleanSymbol = s => {
    s = String(s || "").toUpperCase().trim();
    if (!/^[A-Z0-9]{2,10}$/.test(s)) throw new Error("Geçersiz sembol");
    return s;
  };

  // ------------------------------------------------------------ fiyat verisi
  function parseChart(j) {
    const r = j?.chart?.result?.[0];
    if (!r || !r.timestamp) { const e = new Error("Bu sembol/periyot için veri yok"); e.noData = true; throw e; }
    const q = r.indicators.quote[0], off = r.meta?.gmtoffset ?? 10800, bars = new Map();
    r.timestamp.forEach((t, i) => {
      const o = q.open[i], h = q.high[i], l = q.low[i], c = q.close[i];
      if ([o, h, l, c].some(x => x == null)) return;
      bars.set(t + off, { time: t + off, open: o, high: h, low: l, close: c, volume: q.volume[i] || 0 });
    });
    return [...bars.keys()].sort((a, b) => a - b).map(k => bars.get(k));
  }
  function aggregate(bars, n) {  // saatlik mumları her işlem günü içinde n'li birleştirir
    const out = []; let day = null, count = 0;
    for (const b of bars) {
      const d = Math.floor(b.time / 86400);
      if (d !== day) { day = d; count = 0; }
      if (count % n === 0) out.push({ ...b });
      else { const g = out.at(-1); g.high = Math.max(g.high, b.high); g.low = Math.min(g.low, b.low); g.close = b.close; g.volume += b.volume; }
      count++;
    }
    return out;
  }
  async function yahoo(symbol, interval, range) {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}.IS?interval=${interval}&range=${range}`;
    let last;
    for (let a = 0; a < 3; a++) {  // üstel geri çekilme (429 dahil)
      try {
        const r = await realFetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
        if (r.status === 404) { const e = new Error("HTTP 404"); e.status = 404; throw e; }
        if (!r.ok) { last = Object.assign(new Error("HTTP " + r.status), { status: r.status }); await sleep(1000 * 2 ** a); continue; }
        return parseChart(await r.json());
      } catch (e) { if (e.status === 404 || e.noData) throw e; last = e; await sleep(1000 * 2 ** a); }
    }
    throw last;
  }
  async function market(symbol, period) {
    symbol = cleanSymbol(symbol);
    if (!PERIODS[period]) throw new Error("Geçersiz periyot");
    const bars = await yahoo(symbol, ...PERIODS[period]);
    return GROUP[period] ? aggregate(bars, GROUP[period]) : bars;
  }

  // ------------------------------------------------------------ tarama
  const TTL = { "1d": 900e3, "15m": 120e3 }, RANGES = { "1d": "1y", "15m": "5d" }, cache = new Map();
  async function scanBars(sym, kind) {
    const key = sym + kind, hit = cache.get(key);
    if (hit && Date.now() - hit.t < TTL[kind]) return hit.v;
    const v = await yahoo(sym, kind, RANGES[kind]);
    cache.set(key, { t: Date.now(), v }); return v;
  }
  function ema(a, n) { const k = 2 / (n + 1); let e = a[0]; return a.map((x, i) => i ? (e = x * k + e * (1 - k)) : e); }
  function dailyCheck(bars) {
    if (bars.length < 60) return null;
    const c = bars.map(b => b.close), e8 = ema(c, 8), e13 = ema(c, 13), e21 = ema(c, 21);
    const macd = ema(c, 12).map((x, i) => x - ema(c, 26)[i]), sig = ema(macd, 9), n = c.length - 1;
    const aligned = e8[n] > e13[n] && e13[n] > e21[n];
    const crossed = [n, n - 1].some(i => (e8[i] > e13[i] && e8[i - 1] <= e13[i - 1]) || (e13[i] > e21[i] && e13[i - 1] <= e21[i - 1]));
    const above = c[n] > Math.max(e8[n], e13[n], e21[n]);
    const emaOk = above && (aligned || (crossed && e8[n] > e21[n])), macdOk = macd[n] > sig[n] && macd[n] > 0;
    return { price: c[n], change: (c[n] / c[n - 1] - 1) * 100, ema: emaOk, macd: macdOk, signal: emaOk && macdOk, day: Math.floor(bars[n].time / 86400) };
  }
  const p2 = x => String(x).padStart(2, "0");
  function intraCheck(bars) {
    if (bars.length < 30) return null;
    const c = bars.map(b => b.close), e8 = ema(c, 8), e13 = ema(c, 13), e21 = ema(c, 21), n = c.length - 1;
    const day = Math.floor(bars[n].time / 86400); let pv = 0, vol = 0;
    for (const b of bars) if (Math.floor(b.time / 86400) === day) { pv += (b.high + b.low + b.close) / 3 * b.volume; vol += b.volume; }
    if (!vol) return null;
    const vwap = pv / vol, emaOk = c[n] > e8[n] && e8[n] > e13[n] && e13[n] > e21[n], vwapOk = c[n] > vwap, d = new Date(bars[n].time * 1000);
    return { price: c[n], vwap, vwapDiff: (c[n] / vwap - 1) * 100, ema: emaOk, vwapOk, signal: emaOk && vwapOk, day,
             last: `${p2(d.getUTCDate())}.${p2(d.getUTCMonth() + 1)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}` };
  }
  async function scanOne(sym) {
    let d = null, i = null, failed = false;
    try { d = dailyCheck(await scanBars(sym, "1d")); } catch (e) { failed = true; }
    try { i = intraCheck(await scanBars(sym, "15m")); } catch (e) { failed = true; }
    if (d && i && i.day < d.day) i = null;  // işlem durmuşsa gün içi sinyal verilmez
    if (!d && !i) return [null, failed];
    return [{ symbol: sym, price: (i || d).price, change: d ? d.change : null, daily: d, intra: i, strong: !!(d && i && d.signal && i.signal) }, failed];
  }
  const job = { running: false, done: 0, total: 0, errors: 0, results: [], started: 0, finished: 0 };
  async function startScan() {
    if (job.running) return;
    const codes = [...new Set(BIST100)].sort();
    Object.assign(job, { running: true, done: 0, total: codes.length, errors: 0, results: [], started: Date.now() / 1000, finished: 0 });
    let next = 0;
    const worker = async () => {
      while (next < codes.length) {
        let res = null, failed = false;
        try { [res, failed] = await scanOne(codes[next++]); } catch (e) { failed = true; }
        job.done++; if (failed) job.errors++; if (res) job.results.push(res);
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));  // aynı anda en fazla 6 istek
    job.running = false; job.finished = Date.now() / 1000;
  }
  function scanState() {
    const rank = r => [!r.strong, !r.daily?.signal, !r.intra?.signal, r.symbol];
    const cmp = (a, b) => { const x = rank(a), y = rank(b); for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1; return 0; };
    return { ...job, results: [...job.results].sort(cmp) };
  }

  // ------------------------------------------------------------ haberler
  const newsCache = new Map();
  const safeLink = l => /^https?:\/\//.test(l || "") ? l : "";
  async function media(sym) {
    const hit = newsCache.get(sym);
    if (hit && Date.now() - hit.t < 300e3) return hit.v;
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(sym + " hisse")}&hl=tr&gl=TR&ceid=TR:tr`;
    const r = await realFetch(url); if (!r.ok) throw new Error("HTTP " + r.status);
    const doc = new DOMParser().parseFromString(await r.text(), "text/xml"), txt = (n, t) => n.querySelector(t)?.textContent ?? "";
    const items = [...doc.querySelectorAll("item")].map(n => ({
      title: txt(n, "title").trim(), symbol: sym, source: txt(n, "source") || "Google Haberler", type: "medya",
      time: (Date.parse(txt(n, "pubDate")) || 0) / 1000, url: safeLink(txt(n, "link")), sample: false
    })).sort((a, b) => b.time - a.time).slice(0, 15);
    newsCache.set(sym, { t: Date.now(), v: items }); return items;
  }
  async function getNews(symbol, kind) {
    const symbols = symbol === "POPULER" ? POPULAR : [cleanSymbol(symbol)], items = [], status = [];
    if (kind === "hepsi" || kind === "kap") {
      status.push({ type: "kap", state: "ornek", message: "KAP canlı bağlantısı yok: aşağıdaki KAP kayıtları ÖRNEKTİR. Gerçek bildirimler için kap.org.tr" });
      symbols.slice(0, 3).forEach(s => items.push({ title: `[ÖRNEK] ${s} için bildirim burada görünür. Bu gerçek bir bildirim değildir.`, symbol: s,
        source: "ÖRNEK VERİ", type: "kap", time: 0, url: "https://www.kap.org.tr/", sample: true }));
    }
    if (kind === "hepsi" || kind === "medya") {
      const res = await Promise.allSettled(symbols.map(media));
      const found = res.flatMap(r => r.status === "fulfilled" ? r.value : []).sort((a, b) => b.time - a.time).slice(0, 40);
      const bad = res.filter(r => r.status === "rejected");
      items.push(...found);
      status.push(bad.length ? { type: "medya", state: "hata", message: `Medya haberi alınamadı (${bad.length}/${symbols.length}). ${bad[0].reason?.message || ""}` }
                             : { type: "medya", state: "canli", message: "Medya: Google Haberler" });
    }
    return { items, status };
  }

  // ------------------------------------------------------------ yönlendirme
  window.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input?.url || "";
    if (!url.startsWith("/api")) return realFetch(input, init);
    const u = new URL(url, "http://yerel"), q = Object.fromEntries(u.searchParams);
    const send = (code, obj) => new Response(JSON.stringify(obj), { status: code, headers: { "Content-Type": "application/json" } });
    try {
      if (u.pathname === "/api") return send(200, await market(q.symbol, q.period || "1d"));
      if (u.pathname === "/api/news") return send(200, await getNews(q.symbol || "XU100", q.type || "hepsi"));
      if (u.pathname === "/api/scan") { if (q.start) startScan(); return send(200, scanState()); }
      return send(404, { error: "bulunamadı" });
    } catch (e) {
      const msg = e.status === 404 ? "Sembol bulunamadı" : e.status === 429 ? "Çok fazla istek; biraz bekleyin" : e.message;
      return send(502, { error: msg });
    }
  };
})();
