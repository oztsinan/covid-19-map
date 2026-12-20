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
          <p className="text-2xl font-semibold">The atlas could not be loaded.</p>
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
    <main className="relative bg-ink h-dvh w-full overflow-hidden select-none">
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

      {/* ---------- intro veil ---------- */}
      <AnimatePresence>
        {!ready && (
          <motion.div
            className="absolute inset-0 z-40 grid place-items-center bg-ink"
            exit={{ opacity: 0, transition: { duration: 0.4 } }}
          >
            <div className="text-center">
              <div className="text-2xl font-semibold tracking-tight">Pandemic Atlas</div>
              <div className="mx-auto mt-5 h-0.5 w-32 overflow-hidden rounded-full bg-white/10">
                <motion.div
                  className="h-full w-1/3 bg-white/70"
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
                <div className="text-[17px] font-semibold tracking-tight">Pandemic Atlas</div>
                <div className="label mt-1">COVID-19, 2020–2024</div>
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
            className="pointer-events-none absolute top-[104px] bottom-[168px] left-6 z-20 hidden w-[340px] lg:block"
            initial={{ opacity: 0, x: -20 }}
            animate={ready ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 1.1, ease, delay: 0.45 }}
          >
            <Panel className="scroll-thin pointer-events-auto max-h-full overflow-y-auto p-6">
              <div className="label">Worldwide, {monthLabel(month)}</div>
              <div className="mt-2 text-[38px] leading-none font-bold tracking-tight">
                <CountUp value={worldCases} format={(v) => full(v)} />
              </div>
              <div className="mt-2 text-[12px] text-mute">confirmed cases reported</div>

              <div className="my-5 h-px bg-white/10" />

              <div className="grid grid-cols-2 gap-5">
                <div>
                  <div className="label mb-1">Deaths</div>
                  <CountUp value={worldDeaths} format={(v) => full(v)} className="text-[20px] font-semibold text-ivory" />
                </div>
                <div>
                  <div className="label mb-1">Vaccinated</div>
                  <CountUp value={worldVax} format={(v) => pct(v)} className="text-[20px] font-semibold text-ivory" />
                </div>
              </div>

              <div className="mt-6 space-y-3">
                <div className="label">{METRICS[metric].short} by continent</div>
                {data.continents
                  .map((c) => ({ c, v: c.timeline[metric][m] }))
                  .sort((a, b) => (b.v ?? 0) - (a.v ?? 0))
                  .map(({ c, v }) => (
                    <div key={c.iso}>
                      <div className="mb-1.5 flex justify-between text-[13px]">
                        <span className="text-ivory/80">{c.name}</span>
                        <span className="text-mute tabular">
                          {metricValue(metric, v)}
                          {metric !== "vax" && v != null && " per 1M"}
                        </span>
                      </div>
                      <div className="h-1 overflow-hidden rounded-full bg-white/[0.08]">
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
              "lg:right-6 lg:left-[340px] lg:w-auto lg:translate-x-0",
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
              <div className="mt-0.5 text-[12px] text-ivory tabular">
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
  const dot: Record<MetricKey, string> = { cpm: "#f09a3c", dpm: "#dc6a5f", vax: "#62b7a0" };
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
            metric === k ? "text-ivory" : "text-mute hover:text-ivory",
          )}
        >
          {metric === k && (
            <motion.span
              layoutId={`metric-pill-${id}`}
              className="absolute inset-0 rounded-full bg-white/15"
              transition={{ type: "spring", stiffness: 420, damping: 34 }}
            />
          )}
          <span className="relative size-1.5 rounded-full" style={{ background: dot[k] }} />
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
        <h2 className="text-[22px] leading-tight font-bold tracking-tight">
          {METRICS[metric].label.split(",")[0]}
          <span className="text-mute">{metric === "vax" ? ", one dose" : ""}</span>
        </h2>
        <p className="mt-1 text-[13px] text-mute">{monthLabel(month)}, countries over 250,000 people</p>
      </div>
      <div className="mx-6 h-px bg-white/10" />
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
                  <span className="w-5 text-[13px] text-mute tabular">{i + 1}</span>
                  <span className="flex-1 truncate text-[14px] text-ivory/90 group-hover:text-ivory">{c.name}</span>
                  <span className="text-[13px] text-ivory tabular">{metricValue(metric, v)}</span>
                </div>
                <div className="mt-2 ml-8 h-1 overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className="h-full rounded-full transition-[width] duration-500"
                    style={{
                      width: `${(v / (max || 1)) * 100}%`,
                      background: METRICS[metric].ramp[4],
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
        className="mx-6 mb-5 rounded-full border border-white/10 py-2.5 text-[12px] text-mute transition hover:bg-white/5 hover:text-ivory"
      >
        All {ranking.length} countries
      </button>
    </div>
  );
}

function Legend({ metric }: { metric: MetricKey }) {
  const meta = METRICS[metric];
  const ticks = meta.log ? [0, 100, 1_000, 10_000, meta.max] : [0, 25, 50, 75, 100];
  const fmt = (v: number) => (metric === "vax" ? `${v}%` : compact(v));
  return (
    <Panel className="w-[300px] px-5 py-4">
      <div className="label mb-3 flex justify-between">
        <span>{meta.label.split(",")[0]}</span>
        <span>{meta.unit}</span>
      </div>
      <div className="h-2 rounded-full" style={{ background: `linear-gradient(90deg, ${meta.ramp.join(",")})` }} />
      <div className="relative mt-2 h-3">
        {ticks
          .filter((t) => t <= meta.max)
          .map((t) => (
            <span
              key={t}
              className="absolute -translate-x-1/2 text-[11px] text-mute first:translate-x-0 last:-translate-x-full"
              style={{ left: `${(normalise(metric, t) ?? 0) * 100}%` }}
            >
              {fmt(t)}
            </span>
          ))}
      </div>
      <div className="mt-3 flex items-center gap-2 text-[11px] text-mute">
        <span className="size-2.5 rounded-sm border border-white/10 bg-[#2c2c2e]" /> No data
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
          aria-label={playing ? "Pause" : "Play timeline"}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-ivory text-ink transition-colors hover:bg-white"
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

        <div className="w-[136px] shrink-0">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={months[m]}
              className="text-[20px] leading-none font-semibold whitespace-nowrap"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
            >
              {monthLabel(months[m]).split(" ")[0]}
            </motion.div>
          </AnimatePresence>
          <div className="mt-1.5 text-[12px] text-mute tabular">
            {months[m].slice(0, 4)}, {metric === "vax" ? `${pct(worldVax, 0)} vaccinated` : `${compact(worldCases)} cases`}
          </div>
        </div>

        <div ref={box} className="relative min-w-0 flex-1">
          <svg viewBox="0 0 1000 40" preserveAspectRatio="none" className="absolute inset-x-0 bottom-[26px] h-9 w-full">
            <defs>
              <linearGradient id="wave" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="#ffffff" stopOpacity="0.25" />
                <stop offset="1" stopColor="#ffffff" stopOpacity="0.1" />
              </linearGradient>
              <clipPath id="past">
                <rect x="0" y="0" width={progress * 1000} height="40" />
              </clipPath>
            </defs>
            <path d={wave} fill="white" fillOpacity="0.04" />
            <path d={wave} fill="url(#wave)" clipPath="url(#past)" />
          </svg>
          <div className="absolute inset-x-0 bottom-[25px] h-[2px] rounded-full bg-white/10">
            <div className="h-full rounded-full bg-ivory" style={{ width: `${progress * 100}%` }} />
          </div>
          <input
            type="range"
            className="scrub relative z-10 mt-6 block"
            min={0}
            max={months.length - 1}
            value={m}
            onChange={(e) => setM(Number(e.target.value))}
            aria-label="Month"
            aria-valuetext={monthLabel(months[m])}
          />
          <div className="relative h-3">
            {years.filter(({ i }) => w >= 180 || i > 0).map(({ mo, i }) => {
              const x = (i / (months.length - 1)) * w;
              return (
                <span
                  key={mo}
                  className={clsx(
                    "absolute -translate-x-1/2 text-[11px] transition-colors",
                    mo.slice(0, 4) === months[m].slice(0, 4) ? "text-ivory" : "text-mute",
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
