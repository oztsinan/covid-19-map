"use client";

import { useId, useMemo, useRef, useState } from "react";
import { dateLabel, full } from "@/lib/format";

type Props = {
  data: number[];
  dates: string[];
  color: string;
  label: string;
  height?: number;
  /** index of a highlighted point (e.g. timeline position) */
  marker?: number;
};

const W = 600;

function smoothPath(points: [number, number][], H0: number) {
  if (points.length < 2) return "";
  let d = `M${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i - 1] ?? points[i];
    const [x1, y1] = points[i];
    const [x2, y2] = points[i + 1];
    const [x3, y3] = points[i + 2] ?? points[i + 1];
    const t = 0.18;
    const c1x = x1 + (x2 - x0) * t;
    const c1y = y1 + (y2 - y0) * t;
    const c2x = x2 - (x3 - x1) * t;
    const c2y = y2 - (y3 - y1) * t;
    d += `C${c1x},${Math.min(c1y, H0)} ${c2x},${Math.min(c2y, H0)} ${x2},${y2}`;
  }
  return d;
}

export default function AreaChart({ data, dates, color, label, height = 120, marker }: Props) {
  const id = useId().replace(/:/g, "");
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const H = height;

  const { line, area, max, points } = useMemo(() => {
    const max = Math.max(1, ...data);
    const pts: [number, number][] = data.map((v, i) => [
      (i / Math.max(1, data.length - 1)) * W,
      H - 4 - (v / max) * (H - 14),
    ]);
    const line = smoothPath(pts, H);
    return { line, area: `${line} L${W},${H} L0,${H} Z`, max, points: pts };
  }, [data, H]);

  const active = hover ?? null;

  function onMove(e: React.PointerEvent) {
    const r = ref.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    setHover(Math.max(0, Math.min(data.length - 1, Math.round((x / W) * (data.length - 1)))));
  }

  return (
    <div className="relative">
      <div className="mb-2 flex items-baseline justify-between">
        <span className="eyebrow whitespace-nowrap">{label}</span>
        <span className="font-mono text-[11px] whitespace-nowrap text-mute tabular">
          {active != null ? (
            <>
              <span className="text-ivory">{full(data[active])}</span> · {dateLabel(dates[active])}
            </>
          ) : (
            <>peak {full(max)}</>
          )}
        </span>
      </div>
      <div className="relative">
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="block w-full touch-none"
        style={{ height: H }}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label={`${label}, weekly`}
      >
        <defs>
          <linearGradient id={`f${id}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.45" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((t) => (
          <line key={t} x1="0" x2={W} y1={H * t} y2={H * t} stroke="white" strokeOpacity="0.04" vectorEffect="non-scaling-stroke" />
        ))}
        <path d={area} fill={`url(#f${id})`} />
        <path d={line} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        {marker != null && points[marker] && (
          <line
            x1={points[marker][0]}
            x2={points[marker][0]}
            y1="0"
            y2={H}
            stroke="#d6b46e"
            strokeOpacity="0.35"
            strokeDasharray="2 3"
            vectorEffect="non-scaling-stroke"
          />
        )}
        {active != null && points[active] && (
          <line x1={points[active][0]} x2={points[active][0]} y1="0" y2={H} stroke="white" strokeOpacity="0.25" vectorEffect="non-scaling-stroke" />
        )}
      </svg>
      {active != null && points[active] && (
        <span
          className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-ink"
          style={{
            left: `${(points[active][0] / W) * 100}%`,
            top: points[active][1],
            background: color,
            boxShadow: `0 0 12px ${color}`,
          }}
        />
      )}
      </div>
    </div>
  );
}
