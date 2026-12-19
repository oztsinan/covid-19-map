export type Timeline = { cpm: (number | null)[]; dpm: (number | null)[]; vax: (number | null)[] };

export type Region = {
  iso: string;
  name: string;
  continent: string | null;
  population: number | null;
  cases: number | null;
  deaths: number | null;
  cpm: number | null;
  dpm: number | null;
  cfr: number | null;
  vaccinations: number | null;
  vax: number | null;
  fullVax: number | null;
  boosters: number | null;
  tests: number | null;
  medianAge: number | null;
  lifeExpectancy: number | null;
  gdp: number | null;
  hdi: number | null;
  excess: number | null;
  firstCase: string | null;
  timeline: Timeline;
};

export type Summary = {
  updated: string;
  months: string[];
  weeks: string[];
  world: Region;
  continents: Region[];
  countries: Region[];
};

export type Series = { cases: number[]; deaths: number[] };

export type MetricKey = "cpm" | "dpm" | "vax";

export const METRICS: Record<
  MetricKey,
  { label: string; short: string; unit: string; max: number; log: boolean; ramp: string[] }
> = {
  cpm: {
    label: "Cases per million",
    short: "Cases",
    unit: "per 1M",
    max: 770_000,
    log: true,
    ramp: ["#1a1712", "#3b2c17", "#7a5424", "#c08a3e", "#e8c27a", "#fbecc8"],
  },
  dpm: {
    label: "Deaths per million",
    short: "Deaths",
    unit: "per 1M",
    max: 6_700,
    log: true,
    ramp: ["#1a1314", "#3a1619", "#6e1f24", "#a8333a", "#dc6a5f", "#f8c6b4"],
  },
  vax: {
    label: "Vaccinated, at least one dose",
    short: "Vaccinated",
    unit: "% of people",
    max: 100,
    log: false,
    ramp: ["#121816", "#15302a", "#1f5246", "#2f8070", "#62b7a0", "#c9eedf"],
  },
};

export function normalise(metric: MetricKey, v: number | null | undefined): number | null {
  if (v == null) return null;
  const m = METRICS[metric];
  const x = Math.min(Math.max(v, 0), m.max);
  return m.log ? Math.log10(1 + x) / Math.log10(1 + m.max) : x / m.max;
}

const seriesCache = new Map<string, Promise<Series>>();
export function loadSeries(iso: string): Promise<Series> {
  if (!seriesCache.has(iso)) {
    seriesCache.set(
      iso,
      fetch(`/data/series/${iso}.json`).then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      }),
    );
  }
  return seriesCache.get(iso)!;
}
