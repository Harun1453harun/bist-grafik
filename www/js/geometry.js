// Çizimlerin saf geometri ve zaman dönüşümleri (test edilebilir)

// Zaman -> kesirli mum sırası. Veri dışındaki zamanlar son/ilk aralıkla uzatılır.
export function timeToIndex(times, t) {
  const n = times.length;
  if (n < 2) return 0;
  if (t <= times[0]) return (t - times[0]) / (times[1] - times[0]);
  if (t >= times[n - 1]) return n - 1 + (t - times[n - 1]) / (times[n - 1] - times[n - 2]);
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (times[mid] <= t) lo = mid; else hi = mid; }
  return lo + (t - times[lo]) / (times[hi] - times[lo]);
}
export function indexToTime(times, i) {
  const n = times.length;
  if (n < 2) return times[0] ?? 0;
  if (i <= 0) return times[0] + i * (times[1] - times[0]);
  if (i >= n - 1) return times[n - 1] + (i - (n - 1)) * (times[n - 1] - times[n - 2]);
  const lo = Math.floor(i);
  return times[lo] + (i - lo) * (times[lo + 1] - times[lo]);
}
export function distToSegment(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy;
  const k = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
  return Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy);
}
// a-b doğrusunu grafik genişliğine (dikeyse yüksekliğine) uzatır
export function extend(a, b, width, height) {
  if (Math.abs(b.x - a.x) < 0.5) return [{ x: a.x, y: 0 }, { x: a.x, y: height }];
  const y = x => a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x);
  return [{ x: 0, y: y(0) }, { x: width, y: y(width) }];
}
export function infoText(p1, p2, i1, i2, note) {
  const diff = p2 - p1, pct = p1 ? diff / p1 * 100 : 0, sign = diff >= 0 ? "+" : "";
  return `${sign}${diff.toFixed(2)} (${sign}${pct.toFixed(2)}%) · ${Math.round(i2 - i1)} mum${note ? " · " + note : ""}`;
}

export const FIB_LEVELS = [[0, "#8b95a7"], [0.236, "#ef5350"], [0.382, "#ff9800"], [0.5, "#4caf50"], [0.618, "#009688"], [0.786, "#2f9fe0"], [1, "#8b95a7"], [1.618, "#7e57c2"]];
// 0 seviyesi ikinci noktada, 1 seviyesi ilk noktadadır (hareket yönü korunur)
export const fibPrice = (first, second, level) => second + (first - second) * level;
export const defaultFibLevels = () => FIB_LEVELS.map(([v, color]) => ({ v, color, on: v !== 1.618 }));

