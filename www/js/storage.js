// localStorage erişimi tek yerde. Depolama kapalıysa uygulama yine çalışır.
const PREFIX = "bist.";
export function get(key, fallback) {
  try { return JSON.parse(localStorage.getItem(PREFIX + key)) ?? fallback; } catch { return fallback; }
}
export function set(key, value) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); return true; } catch { return false; }
}
function legacy(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } }

export const COLORS = ["#4ea1ff", "#f2b84b", "#c77dff", "#4fd1a5", "#ff7a90", "#e8e86a"];
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function defaults() {
  return {
    mas: [{ id: uid(), type: "SMA", period: 20, source: "close", color: COLORS[0], width: 1, visible: true }],
    others: { RSI: "14" },
    volume: { on: true, mode: "mum", up: "#26a69a", down: "#ef5350", single: "#35506b" },
    macd: { on: false, mode: "dot", compact: true, source: "close", fast: 12, slow: 26, signal: 9,
            line: "#4ea1ff", sig: "#f2b84b", up: "#26a69a", down: "#ef5350" },
    code: "",
  };
}

// İlk açılışta eski sürümün ayarlarını ("ind", "code") taşır.
export function loadSettings() {
  const saved = get("settings", null), base = defaults();
  if (saved) return { ...base, ...saved, volume: { ...base.volume, ...saved.volume }, macd: { ...base.macd, ...saved.macd } };
  const old = legacy("ind");
  if (old) {
    base.mas = []; base.others = {};
    for (const [name, text] of Object.entries(old)) {
      if (["SMA", "EMA", "WMA"].includes(name)) {
        base.mas.push({ id: uid(), type: name, period: Number(text) || 20, source: "close", color: COLORS[base.mas.length % COLORS.length], width: 1, visible: true });
      } else if (name === "MACD") {
        const [fast, slow, signal] = String(text).split(",").map(Number);
        if (fast && slow && signal) Object.assign(base.macd, { on: true, compact: false, fast, slow, signal });
      } else base.others[name] = text;
    }
  }
  base.code = legacy("code") || "";
  return base;
}
