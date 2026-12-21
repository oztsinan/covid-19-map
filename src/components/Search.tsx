"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { MetricKey, Region } from "@/lib/data";
import { metricValue } from "@/lib/format";
import { Kbd } from "./ui";

type Props = {
  open: boolean;
  onClose: () => void;
  countries: Region[];
  metric: MetricKey;
  monthIndex: number;
  onPick: (iso: string) => void;
};

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default function Search({ open, onClose, countries, metric, monthIndex, onPick }: Props) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);

  const results = useMemo(() => {
    const f = fold(q.trim());
    const all = [...countries].sort((a, b) => a.name.localeCompare(b.name));
    if (!f) return all;
    return all
      .filter((c) => fold(c.name).includes(f) || c.iso.toLowerCase() === f)
      .sort((a, b) => Number(!fold(a.name).startsWith(f)) - Number(!fold(b.name).startsWith(f)));
  }, [q, countries]);

  useEffect(() => {
    if (open) {
      setQ("");
      setActive(0);
      setTimeout(() => input.current?.focus(), 30);
    }
  }, [open]);

  useEffect(() => setActive(0), [q]);

  useEffect(() => {
    list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function key(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(results.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter" && results[active]) {
      onPick(results[active].iso);
    } else if (e.key === "Escape") onClose();
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/20 px-4 pt-[14vh] backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={onClose}
        >
          <motion.div
            role="dialog"
            aria-label="Search countries"
            className="w-full max-w-[520px] overflow-hidden rounded-2xl bg-white shadow-[0_20px_60px_rgba(0,0,0,0.2),0_0_0_0.5px_rgba(0,0,0,0.08)]"
            initial={{ y: 16, scale: 0.98, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 8, scale: 0.98, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-line px-5">
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="#98989d" strokeWidth="1.5">
                <circle cx="7" cy="7" r="5" />
                <path d="M11 11l3.5 3.5" />
              </svg>
              <input
                ref={input}
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={key}
                placeholder="Search 230 countries and territories"
                className="h-14 flex-1 bg-transparent text-[15px] text-ink placeholder:text-mute focus:outline-none"
                aria-controls="search-results"
                aria-activedescendant={results[active] ? `opt-${results[active].iso}` : undefined}
              />
              <Kbd>esc</Kbd>
            </div>
            <ul ref={list} id="search-results" role="listbox" className="scroll-thin max-h-[46vh] overflow-y-auto p-2">
              {results.length === 0 && <li className="px-4 py-8 text-center text-[13px] text-mute">Nothing matches “{q}”.</li>}
              {results.map((c, i) => (
                <li
                  key={c.iso}
                  id={`opt-${c.iso}`}
                  data-i={i}
                  role="option"
                  aria-selected={i === active}
                  onMouseMove={() => setActive(i)}
                  onClick={() => onPick(c.iso)}
                  className={`flex cursor-pointer items-center justify-between rounded-xl px-4 py-2.5 transition-colors ${
                    i === active ? "bg-fill" : ""
                  }`}
                >
                  <span className="flex items-baseline gap-3">
                    <span className="text-[14px] text-ink">{c.name}</span>
                    <span className="text-[12px] text-mute">{c.continent}</span>
                  </span>
                  <span className="text-[12px] text-mute tabular">{metricValue(metric, c.timeline[metric][monthIndex])}</span>
                </li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
