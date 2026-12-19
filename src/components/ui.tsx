"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";

/** Smoothly tweens to a new number whenever `value` changes. */
export function CountUp({
  value,
  format,
  className,
  duration = 700,
}: {
  value: number | null;
  format: (v: number) => string;
  className?: string;
  duration?: number;
}) {
  const [shown, setShown] = useState(value ?? 0);
  const from = useRef(value ?? 0);
  const current = useRef(value ?? 0);

  useEffect(() => {
    if (value == null) return;
    from.current = current.current;
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / duration);
      const e = 1 - Math.pow(1 - p, 4);
      const v = from.current + (value - from.current) * e;
      current.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return <span className={clsx("tabular", className)}>{value == null ? "—" : format(shown)}</span>;
}

export function Panel({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={clsx("glass rounded-[22px]", className)} {...rest}>
      {children}
    </div>
  );
}

export function Stat({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  accent?: string;
}) {
  return (
    <div className="min-w-0">
      <div className="eyebrow mb-1.5 flex items-center gap-1.5">
        {accent && <span className="size-1.5 rounded-full" style={{ background: accent, boxShadow: `0 0 8px ${accent}` }} />}
        {label}
      </div>
      <div className="truncate font-mono text-[19px] leading-none tracking-tight text-ivory tabular">{value}</div>
      {sub && <div className="mt-1.5 truncate text-[11px] text-mute">{sub}</div>}
    </div>
  );
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-mute">{children}</kbd>
  );
}
