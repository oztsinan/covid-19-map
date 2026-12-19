"use client";

import { useEffect, useRef } from "react";
import type { Map as MLMap, ExpressionSpecification, StyleSpecification } from "maplibre-gl";
import type { Topology, GeometryCollection } from "topojson-specification";
import type { FeatureCollection, Geometry } from "geojson";
import { METRICS, type MetricKey } from "@/lib/data";

type Props = {
  metric: MetricKey;
  values: Map<string, number | null>;
  selected: string | null;
  onSelect: (iso: string | null) => void;
  onHover: (h: { iso: string; name: string; x: number; y: number } | null) => void;
  onReady?: () => void;
  padding: { left: number; right: number; top: number; bottom: number };
};

const NO_DATA = "#16171a";

function rampExpression(metric: MetricKey): ExpressionSpecification {
  const ramp = METRICS[metric].ramp;
  const stops: (number | string)[] = [];
  ramp.forEach((c, i) => stops.push(i / (ramp.length - 1), c));
  return [
    "case",
    ["<", ["coalesce", ["feature-state", "v"], -1], 0],
    NO_DATA,
    ["interpolate", ["linear"], ["feature-state", "v"], ...stops],
  ] as unknown as ExpressionSpecification;
}

function graticule(): FeatureCollection {
  const features: FeatureCollection["features"] = [];
  for (let lng = -180; lng < 180; lng += 20) {
    const coords: [number, number][] = [];
    for (let lat = -80; lat <= 80; lat += 2) coords.push([lng, lat]);
    features.push({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } });
  }
  for (let lat = -60; lat <= 60; lat += 20) {
    const coords: [number, number][] = [];
    for (let lng = -180; lng <= 180; lng += 2) coords.push([lng, lat]);
    features.push({ type: "Feature", properties: { eq: lat === 0 }, geometry: { type: "LineString", coordinates: coords } });
  }
  return { type: "FeatureCollection", features };
}

function bboxOf(geom: Geometry): [number, number, number, number] {
  let minX = 180, minY = 90, maxX = -180, maxY = -90;
  const visit = (c: unknown): void => {
    if (typeof (c as number[])[0] === "number") {
      const [x, y] = c as number[];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    } else (c as unknown[]).forEach(visit);
  };
  if ("coordinates" in geom) visit(geom.coordinates);
  return [minX, minY, maxX, maxY];
}

export default function Globe({ metric, values, selected, onSelect, onHover, onReady, padding }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const loaded = useRef(false);
  const features = useRef<Map<string, Geometry>>(new Map());
  const prevSelected = useRef<string | null>(null);
  const hovered = useRef<string | null>(null);
  const interacting = useRef(false);
  const lastInteraction = useRef(0);

  const props = useRef({ metric, values, selected, onSelect, onHover, onReady, padding });
  props.current = { metric, values, selected, onSelect, onHover, onReady, padding };

  /* ---------- create map ---------- */
  useEffect(() => {
    let disposed = false;
    let frame = 0;

    (async () => {
      const [maplibregl, topo, topology] = await Promise.all([
        import("maplibre-gl"),
        import("topojson-client"),
        fetch("/data/countries.topo.json").then((r) => r.json() as Promise<Topology>),
      ]);
      if (disposed || !container.current) return;
      maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");

      const key = Object.keys(topology.objects)[0];
      const countries = topo.feature(topology, topology.objects[key] as GeometryCollection) as FeatureCollection;
      countries.features.forEach((f) => {
        const iso = f.properties?.iso as string;
        features.current.set(iso, f.geometry);
      });

      const style: StyleSpecification = {
        version: 8,
        projection: { type: "globe" },
        sky: {
          "sky-color": "#07080a",
          "horizon-color": "#2a2216",
          "fog-color": "#07080a",
          "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 0.35, 3, 0.15, 5, 0],
        },
        light: { anchor: "map", position: [1.5, 200, 30], color: "#fff4dc", intensity: 0.4 },
        sources: {
          countries: { type: "geojson", data: countries, promoteId: "iso" },
          graticule: { type: "geojson", data: graticule() },
        },
        layers: [
          { id: "ocean", type: "background", paint: { "background-color": "#0a0b0e" } },
          {
            id: "graticule",
            type: "line",
            source: "graticule",
            paint: {
              "line-color": "#d6b46e",
              "line-opacity": ["case", ["==", ["get", "eq"], true], 0.16, 0.06],
              "line-width": 0.6,
            },
          },
          {
            id: "fill",
            type: "fill",
            source: "countries",
            paint: {
              "fill-color": rampExpression(props.current.metric),
              "fill-opacity": ["case", ["boolean", ["feature-state", "hover"], false], 1, 0.94],
              "fill-color-transition": { duration: 450 },
            },
          },
          {
            id: "borders",
            type: "line",
            source: "countries",
            paint: { "line-color": "#000000", "line-opacity": 0.55, "line-width": 0.5 },
          },
          {
            id: "hover",
            type: "line",
            source: "countries",
            paint: {
              "line-color": "#fbecc8",
              "line-width": 1.2,
              "line-opacity": ["case", ["boolean", ["feature-state", "hover"], false], 0.9, 0],
            },
          },
          {
            id: "selected-glow",
            type: "line",
            source: "countries",
            paint: {
              "line-color": "#d6b46e",
              "line-width": 7,
              "line-blur": 6,
              "line-opacity": ["case", ["boolean", ["feature-state", "selected"], false], 0.75, 0],
            },
          },
          {
            id: "selected",
            type: "line",
            source: "countries",
            paint: {
              "line-color": "#fbecc8",
              "line-width": 1.6,
              "line-opacity": ["case", ["boolean", ["feature-state", "selected"], false], 1, 0],
            },
          },
        ],
      };

      const map = new maplibregl.Map({
        container: container.current,
        style,
        center: [32, 28],
        zoom: window.innerWidth < 768 ? 0.9 : 1.75,
        minZoom: 0.6,
        maxZoom: 6,
        attributionControl: false,
        renderWorldCopies: false,
        dragRotate: false,
        pitchWithRotate: false,
        fadeDuration: 0,
      });
      map.touchZoomRotate.disableRotation();
      mapRef.current = map;

      map.on("load", () => {
        loaded.current = true;
        applyValues();
        applySelected(props.current.selected, false);
        props.current.onReady?.();
      });

      map.on("mousemove", "fill", (e) => {
        const f = e.features?.[0];
        if (!f) return;
        const iso = String(f.id);
        if (hovered.current !== iso) {
          if (hovered.current) map.setFeatureState({ source: "countries", id: hovered.current }, { hover: false });
          hovered.current = iso;
          map.setFeatureState({ source: "countries", id: iso }, { hover: true });
        }
        map.getCanvas().style.cursor = "pointer";
        props.current.onHover({ iso, name: String(f.properties?.name ?? iso), x: e.point.x, y: e.point.y });
      });
      map.on("mouseleave", "fill", () => {
        if (hovered.current) map.setFeatureState({ source: "countries", id: hovered.current }, { hover: false });
        hovered.current = null;
        map.getCanvas().style.cursor = "";
        props.current.onHover(null);
      });
      map.on("click", (e) => {
        const f = map.queryRenderedFeatures(e.point, { layers: ["fill"] })[0];
        props.current.onSelect(f ? String(f.id) : null);
      });

      const touch = () => {
        interacting.current = true;
        lastInteraction.current = performance.now();
      };
      const release = () => {
        interacting.current = false;
        lastInteraction.current = performance.now();
      };
      map.on("mousedown", touch);
      map.on("touchstart", touch);
      map.on("wheel", () => (lastInteraction.current = performance.now()));
      map.on("mouseup", release);
      map.on("touchend", release);

      /* gentle idle rotation */
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let last = performance.now();
      const spin = (t: number) => {
        const dt = t - last;
        last = t;
        const idle = t - lastInteraction.current > 6000;
        if (
          !reduced &&
          loaded.current &&
          idle &&
          !interacting.current &&
          !props.current.selected &&
          !map.isMoving() &&
          map.getZoom() < 3
        ) {
          const c = map.getCenter();
          map.jumpTo({ center: [c.lng + dt * 0.0035, c.lat] });
        }
        frame = requestAnimationFrame(spin);
      };
      frame = requestAnimationFrame(spin);
    })();

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      mapRef.current?.remove();
      mapRef.current = null;
      loaded.current = false;
    };
  }, []);

  /* ---------- data → feature state ---------- */
  function applyValues() {
    const map = mapRef.current;
    if (!map || !loaded.current) return;
    const { values } = props.current;
    for (const iso of features.current.keys()) {
      const v = values.get(iso);
      map.setFeatureState({ source: "countries", id: iso }, { v: v == null ? -1 : v });
    }
  }

  function applySelected(iso: string | null, animate = true) {
    const map = mapRef.current;
    if (!map || !loaded.current) return;
    if (prevSelected.current && prevSelected.current !== iso)
      map.setFeatureState({ source: "countries", id: prevSelected.current }, { selected: false });
    prevSelected.current = iso;
    if (!iso) return;
    map.setFeatureState({ source: "countries", id: iso }, { selected: true });
    const geom = features.current.get(iso);
    if (!geom) return;
    let [minX, minY, maxX, maxY] = bboxOf(geom);
    // countries spanning the antimeridian (Russia, Fiji, USA) — frame the bulk instead
    if (maxX - minX > 180) {
      if (iso === "USA") [minX, minY, maxX, maxY] = [-125, 24, -66, 50];
      else if (iso === "RUS") [minX, minY, maxX, maxY] = [28, 41, 180, 78];
      else if (iso === "FJI") [minX, minY, maxX, maxY] = [177, -19.5, 180, -16];
      else if (iso === "NZL") [minX, minY, maxX, maxY] = [166, -47.5, 179, -34];
    }
    const { padding } = props.current;
    const cam = map.cameraForBounds(
      [
        [minX, minY],
        [maxX, maxY],
      ],
      { padding: { top: padding.top + 60, bottom: padding.bottom + 60, left: padding.left + 60, right: padding.right + 60 }, maxZoom: 4 },
    );
    if (!cam) return;
    lastInteraction.current = performance.now();
    map.flyTo({
      center: cam.center,
      zoom: Math.max(1.2, Math.min((cam.zoom ?? 3) - 0.5, 3.6)),
      duration: animate ? 2200 : 0,
      curve: 1.6,
      essential: true,
    });
  }

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded.current) return;
    map.setPaintProperty("fill", "fill-color", rampExpression(metric));
  }, [metric]);

  useEffect(applyValues, [values]);
  useEffect(() => applySelected(selected), [selected]);

  return <div ref={container} style={{ position: "absolute", inset: 0 }} aria-label="Interactive globe of COVID-19 data" role="application" />;
}
