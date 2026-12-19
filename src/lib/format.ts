const compactFmt = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const fullFmt = new Intl.NumberFormat("en-US");

export const compact = (v: number | null | undefined) => (v == null ? "—" : compactFmt.format(v));
export const full = (v: number | null | undefined) => (v == null ? "—" : fullFmt.format(Math.round(v)));
export const pct = (v: number | null | undefined, d = 1) => (v == null ? "—" : `${Math.min(v, 100).toFixed(d)}%`);

export function monthLabel(m: string, style: "long" | "short" = "long") {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("en-US", {
    month: style,
    year: "numeric",
    timeZone: "UTC",
  });
}

export function dateLabel(d: string) {
  return new Date(d + "T00:00:00Z").toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function metricValue(metric: "cpm" | "dpm" | "vax", v: number | null | undefined) {
  if (v == null) return "No data";
  if (metric === "vax") return pct(v);
  return metric === "cpm" ? compact(v) : full(v);
}
