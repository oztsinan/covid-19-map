"use client";

import { useEffect, useRef } from "react";
import type { Map as MLMap, StyleSpecification } from "maplibre-gl";
import type { Topology, GeometryCollection } from "topojson-specification";
import type { FeatureCollection, Geometry } from "geojson";
import { METRICS, type MetricKey } from "@/lib/data";

type Props = {
  metric: MetricKey;
  /** 0–1 rank of each country within the current month; null when there is no figure */
  values: Map<string, number | null>;
  selected: string | null;
  onSelect: (iso: string | null) => void;
  onHover: (h: { iso: string; name: string; x: number; y: number } | null) => void;
  onReady?: () => void;
  padding: { left: number; right: number; top: number; bottom: number };
};

/** NASA Blue Marble with shaded relief and bathymetry. Public domain, served by NASA GIBS. */
const IMAGERY =
  "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg";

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
      countries.features.forEach((f) => features.current.set(f.properties?.iso as string, f.geometry));

      const style: StyleSpecification = {
        version: 8,
        projection: { type: "globe" },
        sky: {
          "sky-color": "#ffffff",
          "horizon-color": "#d9e6f2",
          "fog-color": "#ffffff",
          "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 0.6, 4, 0.2, 6, 0],
        },
        sources: {
          earth: { type: "raster", tiles: [IMAGERY], tileSize: 256, maxzoom: 8 },
          countries: { type: "geojson", data: countries, promoteId: "iso" },
        },
        layers: [
          { id: "page", type: "background", paint: { "background-color": "#f5f5f7" } },
          {
            id: "earth",
            type: "raster",
            source: "earth",
            paint: { "raster-saturation": -0.15, "raster-contrast": -0.05, "raster-fade-duration": 200 },
          },
          {
            id: "fill",
            type: "fill",
            source: "countries",
            paint: {
              "fill-color": METRICS[props.current.metric].color,
              // the bottom of the field stays clear so the imagery shows; the leaders get the strongest wash
              "fill-opacity": [
                "case",
                ["<", ["coalesce", ["feature-state", "v"], -1], 0],
                0,
                ["interpolate", ["linear"], ["feature-state", "v"], 0, 0, 0.4, 0.06, 1, 0.62],
              ],
              "fill-color-transition": { duration: 300 },
            },
          },
          {
            id: "borders",
            type: "line",
            source: "countries",
            paint: { "line-color": "#ffffff", "line-opacity": 0.45, "line-width": 0.5 },
          },
          {
            id: "hover",
            type: "line",
            source: "countries",
            paint: {
              "line-color": "#ffffff",
              "line-width": 1.4,
              "line-opacity": ["case", ["boolean", ["feature-state", "hover"], false], 0.9, 0],
            },
          },
          {
            id: "selected",
            type: "line",
            source: "countries",
            paint: {
              "line-color": "#ffffff",
              "line-width": 2.2,
              "line-opacity": ["case", ["boolean", ["feature-state", "selected"], false], 1, 0],
            },
          },
        ],
      };

      const map = new maplibregl.Map({
        container: container.current,
        style,
        center: [28, 30],
        zoom: window.innerWidth < 768 ? 0.9 : 1.8,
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
        // wait for the first imagery so the globe never appears blank
        map.once("idle", () => props.current.onReady?.());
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
        if (!reduced && loaded.current && idle && !interacting.current && !props.current.selected && !map.isMoving() && map.getZoom() < 3) {
          const c = map.getCenter();
          map.jumpTo({ center: [c.lng + dt * 0.003, c.lat] });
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
      { padding: { top: padding.top + 40, bottom: padding.bottom + 40, left: padding.left + 40, right: padding.right + 40 }, maxZoom: 4 },
    );
    if (!cam) return;
    lastInteraction.current = performance.now();
    map.flyTo({
      center: cam.center,
      zoom: Math.max(1.4, Math.min((cam.zoom ?? 3) - 0.3, 4)),
      duration: animate ? 1800 : 0,
      curve: 1.4,
      essential: true,
    });
  }

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded.current) return;
    map.setPaintProperty("fill", "fill-color", METRICS[metric].color);
  }, [metric]);

  useEffect(applyValues, [values]);
  useEffect(() => applySelected(selected), [selected]);

  return <div ref={container} style={{ position: "absolute", inset: 0 }} aria-label="Interactive globe of COVID-19 data" role="application" />;
}
