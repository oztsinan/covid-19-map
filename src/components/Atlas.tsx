"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import clsx from "clsx";
import Globe from "./Globe";
import CountryPanel from "./CountryPanel";
import Search from "./Search";
import { Kbd } from "./ui";
import { METRICS, type MetricKey, type Summary } from "@/lib/data";
import { compact, metricValue, monthLabel, pct } from "@/lib/format";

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

    const mq = window.matchMedia("(min-width: 768px)");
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
      const typing = (e.target as HTMLElement)?.tagName === "INPUT" && (e.target as HTMLInputElement).type !== "range";
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === "Escape" && !searchOpen) setSelected(null);
      else if (!typing && !searchOpen && data) {
        if (e.key === " ") {
          e.preventDefault();
          setPlaying((p) => !p);
        } else if (e.key === "1") setMetric("cpm");
        else if (e.key === "2") setMetric("dpm");
        else if (e.key === "3") setMetric("vax");
        else if ((e.target as HTMLElement)?.tagName !== "INPUT") {
          if (e.key === "ArrowLeft") setMonthIndex((m) => Math.max(0, (m ?? 0) - 1));
          else if (e.key === "ArrowRight") setMonthIndex((m) => Math.min(data.months.length - 1, (m ?? 0) + 1));
        }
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
    }, 400);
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

  /** Rank within the month (0 = lowest, 1 = highest), so the colour shows who stands out. */
  const values = useMemo(() => {
    const out = new Map<string, number | null>();
    if (!data) return out;
    const has = data.countries
      .filter((c) => c.timeline[metric][m] != null)
      .sort((a, b) => (a.timeline[metric][m] ?? 0) - (b.timeline[metric][m] ?? 0));
    has.forEach((c, i) => out.set(c.iso, has.length > 1 ? i / (has.length - 1) : 1));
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
        ? { left: 360, right: 0, top: 70, bottom: 90 }
        : { left: 0, right: 0, top: 140, bottom: typeof window === "undefined" ? 400 : window.innerHeight * 0.58 },
    [isDesktop],
  );

  if (error) {
    return (
      <main className="grid h-dvh place-items-center px-6 text-center">
        <div>
          <p className="text-[22px] font-semibold">The map could not be loaded.</p>
          <p className="mt-2 text-mute">Please refresh the page.</p>
        </div>
      </main>
    );
  }

  const month = data?.months[m] ?? "";
  const world = data?.world;
  const worldCases = world && world.timeline.cpm[m] != null ? (world.timeline.cpm[m]! * world.population!) / 1e6 : null;
  const worldDeaths = world && world.timeline.dpm[m] != null ? (world.timeline.dpm[m]! * world.population!) / 1e6 : null;
  const worldVax = world?.timeline.vax[m] ?? null;
  const worldLine =
    metric === "vax"
      ? `${pct(worldVax)} of the world vaccinated`
      : metric === "dpm"
        ? `${compact(worldDeaths)} deaths worldwide`
        : `${compact(worldCases)} cases worldwide`;
  const sheetOpen = !isDesktop && !!selectedRegion;

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-page select-none">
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

      {/* ---------- loading ---------- */}
      <AnimatePresence>
        {!ready && (
          <motion.div
            className="absolute inset-0 z-40 grid place-items-center bg-page"
            exit={{ opacity: 0, transition: { duration: 0.4 } }}
          >
            <p className="text-[15px] text-mute">Loading the globe…</p>
          </motion.div>
        )}
      </AnimatePresence>

      {data && world && (
        <>
          {/* ---------- title ---------- */}
          <div className="float absolute top-4 left-4 z-20 rounded-[14px] px-4 py-3">
            <h1 className="text-[17px] leading-tight font-semibold tracking-tight">COVID-19</h1>
            <p className="mt-0.5 text-[13px] text-mute tabular">{worldLine}</p>
            <div className="mt-2.5 hidden items-center gap-2 text-[11px] text-mute md:flex">
              <span>Lower</span>
              <span
                className="h-1.5 w-16 rounded-full"
                style={{ background: `linear-gradient(90deg, ${METRICS[metric].color}10, ${METRICS[metric].color})` }}
              />
              <span>Higher</span>
            </div>
          </div>

          {/* ---------- metric ---------- */}
          <div
            className={clsx(
              "float absolute z-20 rounded-[12px] p-1.5",
              isDesktop ? "top-4 left-1/2 -translate-x-1/2" : "inset-x-4 top-[88px]",
            )}
          >
            <MetricSwitch metric={metric} onChange={setMetric} />
          </div>

          {/* ---------- search ---------- */}
          <button
            onClick={() => setSearchOpen(true)}
            className="float absolute top-4 right-4 z-20 flex h-11 items-center gap-2.5 rounded-full px-4 text-[15px] text-mute transition-colors hover:text-ink"
            aria-label="Find a country"
          >
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7">
              <circle cx="7" cy="7" r="5" />
              <path d="M11 11l3.5 3.5" />
            </svg>
            <span className="hidden md:inline">Search</span>
            <span className="hidden md:inline">
              <Kbd>⌘K</Kbd>
            </span>
          </button>

          {/* ---------- country card (desktop) ---------- */}
          <AnimatePresence>
            {isDesktop && selectedRegion && (
              <motion.div
                key="card"
                className="absolute top-[128px] bottom-[96px] left-4 z-20 flex w-[340px] items-start"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8, transition: { duration: 0.15 } }}
                transition={{ duration: 0.25 }}
              >
                <div className="float flex max-h-full w-full flex-col overflow-hidden rounded-[14px]">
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
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ---------- country sheet (mobile) ---------- */}
          <AnimatePresence>
            {sheetOpen && selectedRegion && (
              <motion.div
                key={selectedRegion.iso}
                className="absolute inset-x-2 bottom-2 z-30 h-[56dvh]"
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ type: "spring", stiffness: 300, damping: 34 }}
              >
                <div className="float flex h-full flex-col overflow-hidden rounded-[18px]">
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
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ---------- timeline ---------- */}
          <div
            className={clsx(
              "absolute bottom-5 left-1/2 z-20 w-[min(560px,calc(100%-32px))] -translate-x-1/2 transition-opacity",
              sheetOpen && "pointer-events-none opacity-0",
            )}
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
            />
          </div>

          {/* ---------- hover tooltip ---------- */}
          {hover && isDesktop && (
            <div className="float pointer-events-none absolute z-30 rounded-[10px] px-3 py-2" style={{ left: hover.x + 16, top: hover.y + 16 }}>
              <div className="text-[13px] font-medium">{byIso.get(hover.iso)?.name ?? hover.name}</div>
              <div className="mt-0.5 text-[12px] text-mute tabular">
                {metricValue(metric, byIso.get(hover.iso)?.timeline[metric][m])}
                {byIso.get(hover.iso)?.timeline[metric][m] != null && ` ${METRICS[metric].unit}`}
              </div>
            </div>
          )}

          <p className="pointer-events-none absolute right-3 bottom-1.5 z-10 hidden text-[10px] text-black/35 md:block">
            Imagery: NASA Blue Marble · Data: Our World in Data
          </p>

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

function MetricSwitch({ metric, onChange }: { metric: MetricKey; onChange: (m: MetricKey) => void }) {
  return (
    <div role="tablist" aria-label="Metric" className="flex rounded-[9px] bg-fill p-0.5">
      {(Object.keys(METRICS) as MetricKey[]).map((k) => (
        <button
          key={k}
          role="tab"
          aria-selected={metric === k}
          onClick={() => onChange(k)}
          className={clsx(
            "flex-1 rounded-[7px] px-4 py-[5px] text-[13px] font-medium transition-[background,box-shadow]",
            metric === k && "bg-white shadow-[0_1px_3px_rgba(0,0,0,0.12),0_0_0_0.5px_rgba(0,0,0,0.04)]",
          )}
        >
          {METRICS[k].short}
        </button>
      ))}
    </div>
  );
}

function Timeline({
  months,
  m,
  setM,
  playing,
  onPlay,
}: {
  months: string[];
  m: number;
  setM: (v: number) => void;
  playing: boolean;
  onPlay: () => void;
}) {
  const progress = (m / (months.length - 1)) * 100;
  return (
    <div className="float flex items-center gap-3.5 rounded-[14px] py-2.5 pr-4 pl-2.5">
      <button
        onClick={onPlay}
        aria-label={playing ? "Pause" : "Play timeline"}
        className="grid size-9 shrink-0 place-items-center rounded-full bg-blue text-white transition-opacity hover:opacity-90"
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
      <div className="w-[76px] shrink-0 text-[15px] font-semibold tabular">{monthLabel(months[m], "short")}</div>
      <input
        type="range"
        className="scrub"
        style={{ "--p": `${progress}%` } as React.CSSProperties}
        min={0}
        max={months.length - 1}
        value={m}
        onChange={(e) => setM(Number(e.target.value))}
        aria-label="Month"
        aria-valuetext={monthLabel(months[m])}
      />
    </div>
  );
}
