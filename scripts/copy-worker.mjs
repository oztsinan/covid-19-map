// MapLibre 6 ships its web worker as a separate module; serve it from /public.
import fs from "node:fs";
fs.copyFileSync("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", "public/maplibre-gl-worker.mjs");
