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
      <div className="mb-1.5 flex justify-between text-[11px]">
        <span className="text-mute">{label}</span>
        <span className="font-mono text-ivory tabular">{pct(value)}</span>
      </div>
      <div className="h-[3px] overflow-hidden rounded-full bg-white/[0.06]">
        <motion.div
          className="h-full rounded-full"
          style={{ background: `linear-gradient(90deg, ${color}55, ${color})`, boxShadow: `0 0 12px ${color}88` }}
          initial={{ width: 0 }}
          animate={{ width: `${w}%` }}
          transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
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
    <div className="flex h-full flex-col">
      <div className="relative px-6 pt-6 pb-5">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 grid size-8 place-items-center rounded-full border border-white/10 text-mute transition hover:border-gold/50 hover:text-ivory"
          aria-label="Close"
        >
          <svg width="10" height="10" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.4">
            <path d="M1 1l8 8M9 1l-8 8" />
          </svg>
        </button>
        <div className="eyebrow">
          {r.continent ?? "Territory"}
          {rank != null && (
            <>
              <span className="mx-2 text-white/20">/</span>
              <span className="text-gold">
                #{rank} of {total}
              </span>{" "}
              by {METRICS[metric].short.toLowerCase()}
            </>
          )}
        </div>
        <h2 className="mt-2 pr-10 font-serif text-[44px] leading-[0.95] tracking-tight text-ivory">{r.name}</h2>
        <div className="mt-4 flex items-baseline gap-2 text-[12px] text-mute">
          <span>{monthLabel(month)}</span>
          <span className="text-white/20">·</span>
          <span className="font-mono text-ivory tabular">
            {metric === "vax" ? (
              <CountUp value={atMonth} format={(v) => pct(v)} />
            ) : (
              <CountUp value={atMonth} format={(v) => full(v)} />
            )}
          </span>
          <span>{METRICS[metric].unit}</span>
        </div>
      </div>

      <div className="hairline mx-6 opacity-60" />

      <div className="scroll-thin flex-1 space-y-7 overflow-y-auto px-6 pt-6 pb-8">
        <div className="grid grid-cols-2 gap-x-6 gap-y-5">
          <Stat
            label="Confirmed cases"
            accent="#d6b46e"
            value={<CountUp value={r.cases} format={full} />}
            sub={`${full(r.cpm)} per million`}
          />
          <Stat
            label="Deaths"
            accent="#dc6a5f"
            value={<CountUp value={r.deaths} format={full} />}
            sub={`${full(r.dpm)} per million`}
          />
          <Stat label="Case fatality" value={r.cfr == null ? "—" : `${r.cfr.toFixed(2)}%`} sub="deaths ÷ confirmed cases" />
          <Stat label="Population" value={compact(r.population)} sub={r.firstCase ? `first case ${dateLabel(r.firstCase)}` : undefined} />
        </div>

        {failed && <p className="text-[12px] text-mute">Weekly history could not be loaded.</p>}
        {!failed && (
          <div className="space-y-6">
            {series ? (
              <>
                <AreaChart data={series.cases} dates={weeks} color="#d6b46e" label="New cases · weekly" marker={weekMarker} />
                <AreaChart data={series.deaths} dates={weeks} color="#dc6a5f" label="Deaths · weekly" height={84} marker={weekMarker} />
              </>
            ) : (
              <div className="space-y-6">
                <div className="h-[146px] animate-pulse rounded-xl bg-white/[0.03]" />
                <div className="h-[110px] animate-pulse rounded-xl bg-white/[0.03]" />
              </div>
            )}
          </div>
        )}

        <div className="space-y-4">
          <div className="eyebrow">Vaccination</div>
          <Bar label="At least one dose" value={r.vax} color="#62b7a0" />
          <Bar label="Fully vaccinated" value={r.fullVax} color="#4f9c88" />
          <Bar label="Boosters per 100 people" value={r.boosters} color="#3b7c6c" />
          {r.vaccinations != null && (
            <p className="text-[11px] text-mute">
              <span className="font-mono text-ivory tabular">{full(r.vaccinations)}</span> doses administered
            </p>
          )}
        </div>

        <div>
          <div className="eyebrow mb-3">Context</div>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/[0.06] bg-white/[0.06]">
            {[
              ["Median age", r.medianAge == null ? "—" : `${r.medianAge} yrs`],
              ["Life expectancy", r.lifeExpectancy == null ? "—" : `${r.lifeExpectancy} yrs`],
              ["GDP per capita", r.gdp == null ? "—" : `$${full(r.gdp)}`],
              ["Human development", r.hdi == null ? "—" : r.hdi.toFixed(3)],
              ["Tests performed", compact(r.tests)],
              ["Excess deaths", compact(r.excess)],
            ].map(([k, v]) => (
              <div key={k} className="bg-ink-2/90 px-4 py-3">
                <dt className="text-[10px] tracking-wide text-mute uppercase">{k}</dt>
                <dd className="mt-1 font-mono text-[13px] text-ivory tabular">{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <p className="text-[10px] leading-relaxed text-white/30">
          {metricValue(metric, atMonth) === "No data"
            ? "No reported figure for the selected month."
            : "Reported figures; true numbers are likely higher where testing was limited."}
        </p>
      </div>
    </div>
  );
}
