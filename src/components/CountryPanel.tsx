"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import AreaChart from "./AreaChart";
import { CountUp, Stat } from "./ui";
import { METRICS, loadSeries, type MetricKey, type Region, type Series } from "@/lib/data";
import { compact, dateLabel, full, metricValue, monthLabel, pct } from "@/lib/format";

type Props = {
  region: Region;
  metric: MetricKey;
  month: string;
  monthIndex: number;
  weeks: string[];
  rank: number | null;
  total: number;
  onClose: () => void;
};

function Bar({ label, value, color }: { label: string; value: number | null; color: string }) {
  const w = value == null ? 0 : Math.min(100, value);
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-[13px]">
        <span className="text-mute">{label}</span>
        <span className="tabular">{pct(value)}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-fill">
        <motion.div
          className="h-full rounded-full"
          style={{ background: color }}
          initial={{ width: 0 }}
          animate={{ width: `${w}%` }}
          transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
        />
      </div>
    </div>
  );
}

export default function CountryPanel({ region: r, metric, month, monthIndex, weeks, rank, total, onClose }: Props) {
  const [series, setSeries] = useState<Series | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    setSeries(null);
    setFailed(false);
    loadSeries(r.iso)
      .then((s) => live && setSeries(s))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [r.iso]);

  const atMonth = r.timeline[metric][monthIndex];
  const weekMarker = weeks.findIndex((w) => w.slice(0, 7) >= month);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="relative px-5 pt-4 pb-4">
        <button
          onClick={onClose}
          className="absolute top-3.5 right-3.5 grid size-7 place-items-center rounded-full bg-fill text-mute transition-colors hover:text-ink"
          aria-label="Close"
        >
          <svg width="9" height="9" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M1 1l8 8M9 1l-8 8" />
          </svg>
        </button>
        <div className="text-[13px] text-mute">
          {r.continent ?? "Territory"}
          {rank != null && `, ranked ${rank} of ${total} by ${METRICS[metric].short.toLowerCase()}`}
        </div>
        <h2 className="mt-0.5 pr-10 text-[24px] leading-tight font-bold tracking-tight">{r.name}</h2>
        <div className="mt-1.5 text-[13px] text-mute">
          {monthLabel(month)}:{" "}
          <span className="font-semibold text-ink tabular">
            {metric === "vax" ? <CountUp value={atMonth} format={(v) => pct(v)} /> : <CountUp value={atMonth} format={(v) => full(v)} />}
          </span>{" "}
          {METRICS[metric].unit}
        </div>
      </div>

      <div className="mx-5 h-px bg-line" />

      <div className="scroll-thin min-h-0 flex-1 space-y-6 overflow-y-auto px-5 pt-4 pb-5">
        <div className="grid grid-cols-2 gap-x-5 gap-y-4">
          <Stat label="Total cases" accent="#ff9500" value={<CountUp value={r.cases} format={full} />} sub={`${full(r.cpm)} per million`} />
          <Stat label="Total deaths" accent="#ff3b30" value={<CountUp value={r.deaths} format={full} />} sub={`${full(r.dpm)} per million`} />
          <Stat label="Case fatality" value={r.cfr == null ? "—" : `${r.cfr.toFixed(2)}%`} sub="Deaths ÷ cases" />
          <Stat label="Population" value={compact(r.population)} sub={r.firstCase ? `First case ${dateLabel(r.firstCase)}` : undefined} />
        </div>

        {failed && <p className="text-[13px] text-mute">Weekly history could not be loaded.</p>}
        {!failed &&
          (series ? (
            <div className="space-y-5">
              <AreaChart data={series.cases} dates={weeks} color="#ff9500" label="New cases per week" height={96} marker={weekMarker} />
              <AreaChart data={series.deaths} dates={weeks} color="#ff3b30" label="Deaths per week" height={72} marker={weekMarker} />
            </div>
          ) : (
            <div className="space-y-5">
              <div className="h-[118px] animate-pulse rounded-xl bg-fill" />
              <div className="h-[94px] animate-pulse rounded-xl bg-fill" />
            </div>
          ))}

        <div className="space-y-3.5">
          <div className="text-[15px] font-semibold">Vaccination</div>
          <Bar label="At least one dose" value={r.vax} color="#34c759" />
          <Bar label="Fully vaccinated" value={r.fullVax} color="#30a14e" />
          <Bar label="Boosters per 100 people" value={r.boosters} color="#248a3d" />
          {r.vaccinations != null && (
            <p className="text-[13px] text-mute">
              <span className="text-ink tabular">{full(r.vaccinations)}</span> doses given
            </p>
          )}
        </div>

        <div>
          <div className="mb-2 text-[15px] font-semibold">Context</div>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-line">
            {[
              ["Median age", r.medianAge == null ? "—" : `${r.medianAge} yrs`],
              ["Life expectancy", r.lifeExpectancy == null ? "—" : `${r.lifeExpectancy} yrs`],
              ["GDP per person", r.gdp == null ? "—" : `$${full(r.gdp)}`],
              ["Human development", r.hdi == null ? "—" : r.hdi.toFixed(3)],
              ["Tests", compact(r.tests)],
              ["Excess deaths", compact(r.excess)],
            ].map(([k, v]) => (
              <div key={k} className="bg-white px-3.5 py-2.5">
                <dt className="text-[12px] text-mute">{k}</dt>
                <dd className="mt-0.5 text-[15px] font-medium tabular">{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <p className="text-[11px] leading-relaxed text-mute">
          {metricValue(metric, atMonth) === "No data"
            ? "No reported figure for the selected month."
            : "Reported figures. True numbers are likely higher where testing was limited."}
        </p>
      </div>
    </div>
  );
}
