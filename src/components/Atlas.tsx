"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import clsx from "clsx";
import Globe from "./Globe";
import CountryPanel from "./CountryPanel";
import Search from "./Search";
import { CountUp, Kbd, Panel } from "./ui";
import { METRICS, loadSeries, normalise, type MetricKey, type Region, type Summary } from "@/lib/data";
import { compact, full, metricValue, monthLabel, pct } from "@/lib/format";

const ease = [0.16, 1, 0.3, 1] as const;

export default function Atlas() {
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState(false);
  const [ready, setReady] = useState(false);
  const [metric, setMetric] = useState<MetricKey>("cpm");
  const [monthIndex, setMonthIndex] = useState<number | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [hover, setHover] = useState<{ iso: string; name: string; x: number; y: number } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [isDesktop, setIsDesktop] = useState(true);

  /* ---------- load + restore URL state ---------- */
  useEffect(() => {
    fetch("/data/summary.json")
      .then((r) => r.json() as Promise<Summary>)
      .then((s) => {
        const p = new URLSearchParams(window.location.search);
        const m = p.get("metric");
        if (m && m in METRICS) setMetric(m as MetricKey);
        const t = s.months.indexOf(p.get("month") ?? "");
        setMonthIndex(t >= 0 ? t : s.months.length - 1);
        const c = p.get("country")?.toUpperCase();
        if (c && s.countries.some((x) => x.iso === c)) setSelected(c);
        setData(s);
      })
      .catch(() => setError(true));

    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!data || monthIndex == null) return;
    const p = new URLSearchParams();
    if (selected) p.set("country", selected);
    if (metric !== "cpm") p.set("metric", metric);
    if (monthIndex !== data.months.length - 1) p.set("month", data.months[monthIndex]);
    const qs = p.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [data, selected, metric, monthIndex]);

  /* ---------- keyboard ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.tagName === "INPUT";
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === "Escape" && !searchOpen) setSelected(null);
      else if (!typing && !searchOpen && data) {
        if (e.key === " ") {
          e.preventDefault();
          setPlaying((p) => !p);
        } else if (e.key === "ArrowLeft") setMonthIndex((m) => Math.max(0, (m ?? 0) - 1));
        else if (e.key === "ArrowRight") setMonthIndex((m) => Math.min(data.months.length - 1, (m ?? 0) + 1));
        else if (e.key === "1") setMetric("cpm");
        else if (e.key === "2") setMetric("dpm");
        else if (e.key === "3") setMetric("vax");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [data, searchOpen]);

  /* ---------- playback ---------- */
  useEffect(() => {
    if (!playing || !data) return;
    const last = data.months.length - 1;
    const id = setInterval(() => {
      setMonthIndex((m) => {
        const next = (m ?? 0) + 1;
        if (next > last) {
          setPlaying(false);
          return last;
        }
        return next;
      });
    }, 420);
    return () => clearInterval(id);
  }, [playing, data]);

  const togglePlay = useCallback(() => {
    if (!data) return;
    if (!playing && monthIndex === data.months.length - 1) setMonthIndex(0);
    setPlaying((p) => !p);
  }, [playing, monthIndex, data]);

  /* ---------- derived ---------- */
  const m = monthIndex ?? 0;
  const byIso = useMemo(() => new Map(data?.countries.map((c) => [c.iso, c]) ?? []), [data]);

  const values = useMemo(() => {
    const out = new Map<string, number | null>();
    data?.countries.forEach((c) => out.set(c.iso, normalise(metric, c.timeline[metric][m])));
    return out;
  }, [data, metric, m]);

  const ranking = useMemo(() => {
    if (!data) return [];
    return data.countries
      .filter((c) => c.timeline[metric][m] != null && (c.population ?? 0) > 250_000)
      .sort((a, b) => (b.timeline[metric][m] ?? 0) - (a.timeline[metric][m] ?? 0));
  }, [data, metric, m]);

  const selectedRegion = selected ? byIso.get(selected) ?? null : null;
  const selectedRank = selected ? ranking.findIndex((c) => c.iso === selected) : -1;

  const pick = useCallback((iso: string | null) => {
    setSelected(iso);
    setSearchOpen(false);
  }, []);

  const padding = useMemo(
    () =>
      isDesktop
        ? { left: 380, right: 440, top: 90, bottom: 150 }
        : { left: 0, right: 0, top: 80, bottom: typeof window === "undefined" ? 400 : window.innerHeight * 0.6 },
    [isDesktop],
  );

  if (error) {
    return (
      <main className="grid h-dvh place-items-center bg-ink px-6 text-center">
        <div>
          <p className="font-serif text-4xl">The atlas could not be loaded.</p>
          <p className="mt-3 text-mute">Please refresh the page.</p>
        </div>
      </main>
    );
  }

  const month = data?.months[m] ?? "";
  const world = data?.world;
  const worldCases = world && world.timeline.cpm[m] != null ? (world.timeline.cpm[m]! * world.population!) / 1e6 : null;
  const worldDeaths = world && world.timeline.dpm[m] != null ? (world.timeline.dpm[m]! * world.population!) / 1e6 : null;
  const worldVax = world?.timeline.vax[m] ?? null;

  return (
    <main className="space relative h-dvh w-full overflow-hidden select-none">
      <div className="stars absolute inset-0" />

      {data && (
        <Globe
          metric={metric}
          values={values}
          selected={selected}
          onSelect={pick}
          onHover={setHover}
          onReady={() => setReady(true)}
          padding={padding}
        />
      )}

      <div className="vignette absolute inset-0" />
      <div className="grain absolute inset-0" />

      {/* ---------- intro veil ---------- */}
      <AnimatePresence>
        {!ready && (
          <motion.div
            className="absolute inset-0 z-40 grid place-items-center bg-ink"
            exit={{ opacity: 0, transition: { duration: 1.2, ease } }}
          >
            <div className="text-center">
              <div className="eyebrow animate-rise">COVID-19 · 2020 — 2024</div>
              <div className="mt-4 animate-rise font-serif text-6xl italic [animation-delay:120ms] md:text-7xl">
                <span className="gold-text">Pandemic Atlas</span>
              </div>
              <div className="mx-auto mt-8 h-px w-40 overflow-hidden bg-white/10">
                <motion.div
                  className="h-full w-1/3 bg-gold"
                  animate={{ x: ["-100%", "300%"] }}
                  transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {data && world && (
        <>
          {/* ---------- header ---------- */}
          <motion.header
            className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-4 p-4 md:p-6"
            initial={{ opacity: 0, y: -12 }}
            animate={ready ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 1, ease, delay: 0.3 }}
          >
            <a href="/" className="pointer-events-auto group flex items-center gap-3" aria-label="Pandemic Atlas home">
              <img src="/icon.svg" alt="" className="size-9 rounded-[10px] ring-1 ring-white/10" />
              <div className="leading-none">
                <div className="font-serif text-[26px] italic tracking-tight">
                  <span className="gold-text">Pandemic Atlas</span>
                </div>
                <div className="eyebrow mt-1 !text-[9px]">
                  COVID-19<span className="hidden sm:inline"> · {data.countries.length} countries</span> · 2020—2024
                </div>
              </div>
            </a>

            <div className="pointer-events-auto flex items-center gap-2">
              <MetricSwitch id="desk" metric={metric} onChange={setMetric} className="hidden md:flex" />
              <button
                onClick={() => setSearchOpen(true)}
                className="glass flex h-11 items-center gap-3 rounded-full pr-3 pl-4 text-[13px] text-mute transition hover:text-ivory"
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <circle cx="7" cy="7" r="5" />
                  <path d="M11 11l3.5 3.5" />
                </svg>
                <span className="hidden sm:inline">Find a country</span>
                <span className="hidden sm:inline">
                  <Kbd>⌘K</Kbd>
                </span>
              </button>
            </div>
          </motion.header>

          <div className="absolute inset-x-4 top-[76px] z-20 md:hidden">
            <MetricSwitch id="mob" metric={metric} onChange={setMetric} className="flex w-full" />
          </div>

          {/* ---------- world (desktop) ---------- */}
          <motion.aside
            className="absolute top-[104px] left-6 z-20 hidden w-[340px] lg:block"
            initial={{ opacity: 0, x: -20 }}
            animate={ready ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 1.1, ease, delay: 0.45 }}
          >
            <Panel className="p-6">
              <div className="eyebrow">Worldwide · {monthLabel(month)}</div>
              <div className="mt-4 font-serif text-[52px] leading-none tracking-tight">
                <CountUp value={worldCases} format={(v) => full(v)} className="gold-text" />
              </div>
              <div className="mt-2 text-[12px] text-mute">confirmed cases reported</div>

              <div className="hairline my-5 opacity-50" />

              <div className="grid grid-cols-2 gap-5">
                <div>
                  <div className="eyebrow mb-1.5">Deaths</div>
                  <CountUp value={worldDeaths} format={(v) => full(v)} className="font-mono text-[18px] text-ivory" />
                </div>
                <div>
                  <div className="eyebrow mb-1.5">Vaccinated</div>
                  <CountUp value={worldVax} format={(v) => pct(v)} className="font-mono text-[18px] text-ivory" />
                </div>
              </div>

              <div className="mt-6 space-y-3">
                <div className="eyebrow">By continent · {METRICS[metric].short.toLowerCase()}</div>
                {data.continents
                  .map((c) => ({ c, v: c.timeline[metric][m] }))
                  .sort((a, b) => (b.v ?? 0) - (a.v ?? 0))
                  .map(({ c, v }) => (
                    <div key={c.iso}>
                      <div className="mb-1 flex justify-between text-[11px]">
                        <span className="text-ivory/80">{c.name}</span>
                        <span className="font-mono text-mute tabular">
                          {metricValue(metric, v)}
                          {metric !== "vax" && v != null && <span className="text-white/25"> /1M</span>}
                        </span>
                      </div>
                      <div className="h-[2px] overflow-hidden rounded-full bg-white/[0.05]">
                        <div
                          className="h-full rounded-full transition-[width] duration-500"
                          style={{
                            width: `${(normalise(metric, v) ?? 0) * 100}%`,
                            background: METRICS[metric].ramp[4],
                          }}
                        />
                      </div>
                    </div>
                  ))}
              </div>
            </Panel>
          </motion.aside>

          {/* ---------- ranking / country (desktop) ---------- */}
          <AnimatePresence mode="wait">
            {isDesktop && (
              <motion.aside
                key={selectedRegion ? `c-${selectedRegion.iso}` : "ranking"}
                className="absolute top-[104px] right-6 bottom-[150px] z-20 w-[400px]"
                initial={{ opacity: 0, x: 24 }}
                animate={ready ? { opacity: 1, x: 0 } : {}}
                exit={{ opacity: 0, x: 24, transition: { duration: 0.25 } }}
                transition={{ duration: 0.8, ease, delay: selectedRegion ? 0 : 0.55 }}
              >
                <Panel className="h-full overflow-hidden">
                  {selectedRegion ? (
                    <CountryPanel
                      region={selectedRegion}
                      metric={metric}
                      month={month}
                      monthIndex={m}
                      weeks={data.weeks}
                      rank={selectedRank >= 0 ? selectedRank + 1 : null}
                      total={ranking.length}
                      onClose={() => setSelected(null)}
                    />
                  ) : (
                    <Ranking ranking={ranking} metric={metric} m={m} month={month} onPick={pick} onMore={() => setSearchOpen(true)} />
                  )}
                </Panel>
              </motion.aside>
            )}
          </AnimatePresence>

          {/* ---------- country sheet (mobile) ---------- */}
          <AnimatePresence>
            {!isDesktop && selectedRegion && (
              <motion.div
                key={selectedRegion.iso}
                className="absolute inset-x-2 bottom-2 z-30 h-[62dvh]"
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ type: "spring", stiffness: 260, damping: 32 }}
              >
                <Panel className="h-full overflow-hidden">
                  <CountryPanel
                    region={selectedRegion}
                    metric={metric}
                    month={month}
                    monthIndex={m}
                    weeks={data.weeks}
                    rank={selectedRank >= 0 ? selectedRank + 1 : null}
                    total={ranking.length}
                    onClose={() => setSelected(null)}
                  />
                </Panel>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ---------- timeline ---------- */}
          <motion.div
            className={clsx(
              "absolute inset-x-2 bottom-2 z-20 md:inset-x-auto md:bottom-6 md:left-1/2 md:w-[min(760px,calc(100vw-48px))] md:-translate-x-1/2",
              "lg:left-[calc(50%-30px)] lg:w-[min(600px,calc(100vw-860px))] xl:w-[min(720px,calc(100vw-860px))]",
              !isDesktop && selectedRegion && "pointer-events-none",
            )}
            initial={{ opacity: 0, y: 20 }}
            animate={ready ? { opacity: !isDesktop && selectedRegion ? 0 : 1, y: 0 } : {}}
            transition={{ duration: ready && selectedRegion ? 0.3 : 1, ease, delay: selectedRegion ? 0 : 0.6 }}
          >
            <Timeline
              months={data.months}
              m={m}
              setM={(v) => {
                setPlaying(false);
                setMonthIndex(v);
              }}
              playing={playing}
              onPlay={togglePlay}
              metric={metric}
              worldCases={worldCases}
              worldVax={worldVax}
            />
          </motion.div>

          {/* ---------- legend ---------- */}
          <motion.div
            className="absolute bottom-6 left-6 z-20 hidden lg:block"
            initial={{ opacity: 0 }}
            animate={ready ? { opacity: 1 } : {}}
            transition={{ duration: 1, delay: 0.8 }}
          >
            <Legend metric={metric} />
          </motion.div>

          {/* ---------- hover tooltip ---------- */}
          {hover && isDesktop && (
            <div
              className="glass pointer-events-none absolute z-30 rounded-xl px-3.5 py-2.5"
              style={{ left: hover.x + 18, top: hover.y + 18 }}
            >
              <div className="text-[13px] text-ivory">{byIso.get(hover.iso)?.name ?? hover.name}</div>
              <div className="mt-0.5 font-mono text-[11px] text-gold tabular">
                {metricValue(metric, byIso.get(hover.iso)?.timeline[metric][m])}
                {byIso.get(hover.iso)?.timeline[metric][m] != null && (
                  <span className="text-mute"> {METRICS[metric].unit}</span>
                )}
              </div>
            </div>
          )}

          <Search
            open={searchOpen}
            onClose={() => setSearchOpen(false)}
            countries={data.countries}
            metric={metric}
            monthIndex={m}
            onPick={pick}
          />
        </>
      )}
    </main>
  );
}

/* ================================================================ */

function MetricSwitch({
  id,
  metric,
  onChange,
  className,
}: {
  id: string;
  metric: MetricKey;
  onChange: (m: MetricKey) => void;
  className?: string;
}) {
  const dot: Record<MetricKey, string> = { cpm: "#d6b46e", dpm: "#dc6a5f", vax: "#62b7a0" };
  return (
    <div role="tablist" aria-label="Metric" className={clsx("glass h-11 items-center rounded-full p-1", className)}>
      {(Object.keys(METRICS) as MetricKey[]).map((k) => (
        <button
          key={k}
          role="tab"
          aria-selected={metric === k}
          onClick={() => onChange(k)}
          className={clsx(
            "relative flex h-full flex-1 items-center justify-center gap-2 rounded-full px-4 text-[13px] transition-colors",
            metric === k ? "text-ink" : "text-mute hover:text-ivory",
          )}
        >
          {metric === k && (
            <motion.span
              layoutId={`metric-pill-${id}`}
              className="absolute inset-0 rounded-full bg-linear-to-b from-[#fbecc8] to-[#d6b46e] shadow-[0_0_24px_rgba(214,180,110,0.35)]"
              transition={{ type: "spring", stiffness: 420, damping: 34 }}
            />
          )}
          <span className="relative size-1.5 rounded-full" style={{ background: metric === k ? "#07080a" : dot[k] }} />
          <span className="relative">{METRICS[k].short}</span>
        </button>
      ))}
    </div>
  );
}

function Ranking({
  ranking,
  metric,
  m,
  month,
  onPick,
  onMore,
}: {
  ranking: Region[];
  metric: MetricKey;
  m: number;
  month: string;
  onPick: (iso: string) => void;
  onMore: () => void;
}) {
  const top = ranking.slice(0, 14);
  const max = top[0]?.timeline[metric][m] ?? 1;
  return (
    <div className="flex h-full flex-col">
      <div className="px-6 pt-6 pb-4">
        <div className="eyebrow">Leaderboard · {monthLabel(month, "short")}</div>
        <h2 className="mt-2 font-serif text-[30px] leading-tight tracking-tight">
          {METRICS[metric].label.split(",")[0]}
          <span className="text-mute italic">{metric === "vax" ? ", one dose" : ""}</span>
        </h2>
        <p className="mt-1 text-[11px] text-mute">Countries above 250k people · click to explore</p>
      </div>
      <div className="hairline mx-6 opacity-50" />
      <ol className="scroll-thin flex-1 overflow-y-auto px-3 py-3">
        {top.map((c, i) => {
          const v = c.timeline[metric][m] ?? 0;
          return (
            <li key={c.iso}>
              <button
                onClick={() => onPick(c.iso)}
                className="group w-full rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-white/[0.04]"
              >
                <div className="flex items-baseline gap-3">
                  <span className="w-5 font-mono text-[11px] text-white/30 tabular">{String(i + 1).padStart(2, "0")}</span>
                  <span className="flex-1 truncate text-[14px] text-ivory/90 group-hover:text-ivory">{c.name}</span>
                  <span className="font-mono text-[12px] text-gold tabular">{metricValue(metric, v)}</span>
                </div>
                <div className="mt-2 ml-8 h-[2px] overflow-hidden rounded-full bg-white/[0.04]">
                  <div
                    className="h-full rounded-full transition-[width] duration-500"
                    style={{
                      width: `${(v / (max || 1)) * 100}%`,
                      background: `linear-gradient(90deg, ${METRICS[metric].ramp[2]}, ${METRICS[metric].ramp[4]})`,
                    }}
                  />
                </div>
              </button>
            </li>
          );
        })}
      </ol>
      <button
        onClick={onMore}
        className="mx-6 mb-5 rounded-full border border-white/10 py-2.5 text-[12px] text-mute transition hover:border-gold/40 hover:text-ivory"
      >
        All {ranking.length} countries
      </button>
    </div>
  );
}

function Legend({ metric }: { metric: MetricKey }) {
  const meta = METRICS[metric];
  const ticks = meta.log ? [0, 100, 1_000, 10_000, 100_000, meta.max] : [0, 25, 50, 75, 100];
  const fmt = (v: number) => (metric === "vax" ? `${v}%` : compact(v));
  return (
    <Panel className="w-[300px] px-5 py-4">
      <div className="eyebrow mb-3 flex justify-between">
        <span>{meta.label.split(",")[0]}</span>
        <span className="normal-case tracking-normal">{meta.unit}</span>
      </div>
      <div className="h-2 rounded-full" style={{ background: `linear-gradient(90deg, ${meta.ramp.join(",")})` }} />
      <div className="relative mt-2 h-3">
        {ticks
          .filter((t) => t <= meta.max)
          .map((t) => (
            <span
              key={t}
              className="absolute -translate-x-1/2 font-mono text-[9px] text-mute first:translate-x-0 last:-translate-x-full"
              style={{ left: `${(normalise(metric, t) ?? 0) * 100}%` }}
            >
              {fmt(t)}
            </span>
          ))}
      </div>
      <div className="mt-3 flex items-center gap-2 text-[10px] text-mute">
        <span className="size-2.5 rounded-sm border border-white/10 bg-[#16171a]" /> No data
      </div>
    </Panel>
  );
}

function Timeline({
  months,
  m,
  setM,
  playing,
  onPlay,
  metric,
  worldCases,
  worldVax,
}: {
  months: string[];
  m: number;
  setM: (v: number) => void;
  playing: boolean;
  onPlay: () => void;
  metric: MetricKey;
  worldCases: number | null;
  worldVax: number | null;
}) {
  const [wave, setWave] = useState<string>("");
  const [w, setW] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadSeries("OWID_WRL")
      .then((s) => {
        // monthly sums of weekly series → silhouette behind the scrubber
        const per = Math.ceil(s.cases.length / months.length);
        const pts: number[] = [];
        for (let i = 0; i < months.length; i++) pts.push(s.cases.slice(i * per, i * per + per).reduce((a, b) => a + b, 0));
        const max = Math.max(...pts);
        const d = pts
          .map((v, i) => `${i === 0 ? "M" : "L"}${(i / (pts.length - 1)) * 1000},${40 - Math.pow(v / max, 0.6) * 36}`)
          .join(" ");
        setWave(`${d} L1000,40 L0,40 Z`);
      })
      .catch(() => {});
  }, [months.length]);

  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const years = months.map((mo, i) => ({ mo, i })).filter(({ mo }) => mo.endsWith("-01"));
  const progress = m / (months.length - 1);

  return (
    <Panel className="px-4 py-3 md:px-5 md:py-4">
      <div className="flex items-center gap-4">
        <button
          onClick={onPlay}
          aria-label={playing ? "Pause" : "Play the pandemic"}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-linear-to-b from-[#fbecc8] to-[#c59d52] text-ink shadow-[0_0_30px_rgba(214,180,110,0.35)] transition hover:scale-105 active:scale-95"
        >
          {playing ? (
            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
              <rect x="2" y="1" width="2.6" height="10" rx="0.6" />
              <rect x="7.4" y="1" width="2.6" height="10" rx="0.6" />
            </svg>
          ) : (
            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
              <path d="M3 1.4v9.2a.6.6 0 00.9.5l7.4-4.6a.6.6 0 000-1L3.9.9a.6.6 0 00-.9.5z" />
            </svg>
          )}
        </button>

        <div className="w-[128px] shrink-0">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={months[m]}
              className="font-serif text-[26px] leading-none whitespace-nowrap italic"
              initial={{ opacity: 0, y: 8, filter: "blur(4px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -8, filter: "blur(4px)" }}
              transition={{ duration: 0.35, ease }}
            >
              {monthLabel(months[m]).split(" ")[0]}
            </motion.div>
          </AnimatePresence>
          <div className="mt-1 font-mono text-[11px] text-mute tabular">
            {months[m].slice(0, 4)} ·{" "}
            <span className="text-gold">{metric === "vax" ? pct(worldVax, 0) : compact(worldCases)}</span>
          </div>
        </div>

        <div ref={box} className="relative min-w-0 flex-1">
          <svg viewBox="0 0 1000 40" preserveAspectRatio="none" className="absolute inset-x-0 bottom-[14px] h-9 w-full">
            <defs>
              <linearGradient id="wave" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="#d6b46e" stopOpacity="0.35" />
                <stop offset="1" stopColor="#d6b46e" stopOpacity="0" />
              </linearGradient>
              <clipPath id="past">
                <rect x="0" y="0" width={progress * 1000} height="40" />
              </clipPath>
            </defs>
            <path d={wave} fill="white" fillOpacity="0.04" />
            <path d={wave} fill="url(#wave)" clipPath="url(#past)" />
          </svg>
          <div className="absolute inset-x-0 bottom-[13px] h-[2px] rounded-full bg-white/10">
            <div className="h-full rounded-full bg-linear-to-r from-gold/40 to-gold" style={{ width: `${progress * 100}%` }} />
          </div>
          <input
            type="range"
            className="scrub relative z-10 mt-6"
            min={0}
            max={months.length - 1}
            value={m}
            onChange={(e) => setM(Number(e.target.value))}
            aria-label="Month"
            aria-valuetext={monthLabel(months[m])}
          />
          <div className="relative h-3">
            {years.map(({ mo, i }) => {
              const x = (i / (months.length - 1)) * w;
              return (
                <span
                  key={mo}
                  className={clsx(
                    "absolute -translate-x-1/2 font-mono text-[9px] transition-colors",
                    mo.slice(0, 4) === months[m].slice(0, 4) ? "text-gold" : "text-white/30",
                  )}
                  style={{ left: Math.max(10, x) }}
                >
                  {w < 360 ? `'${mo.slice(2, 4)}` : mo.slice(0, 4)}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </Panel>
  );
}
