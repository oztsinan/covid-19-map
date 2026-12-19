/**
 * Builds the static datasets served from /public/data.
 *
 * Sources (both public, no API key):
 *  - Our World in Data COVID-19 dataset (archived, final release Aug 2024)
 *  - Natural Earth 1:50m admin-0 countries
 *
 * Usage:
 *   node scripts/build-data.mjs                 # downloads sources
 *   node scripts/build-data.mjs data.csv ne.geojson   # uses local copies
 */
import fs from "node:fs/promises";
import path from "node:path";
import mapshaper from "mapshaper";

const OWID_CSV =
  "https://raw.githubusercontent.com/owid/covid-19-data/master/public/data/owid-covid-data.csv";
const NE_GEOJSON =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson";

const OUT = path.resolve("public/data");
const [csvArg, geoArg] = process.argv.slice(2);

async function load(local, url) {
  if (local) return fs.readFile(local, "utf8");
  console.log(`↓ ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return res.text();
}

/* Natural Earth ADM0_A3 → OWID code, where they differ */
const GEO_ALIASES = { SDS: "SSD", KOS: "OWID_KOS", PSX: "PSE", SAH: "ESH" };
const KEEP_AGGREGATES = new Set(["OWID_KOS"]);
const CONTINENTS = {
  OWID_AFR: "Africa",
  OWID_ASI: "Asia",
  OWID_EUR: "Europe",
  OWID_NAM: "North America",
  OWID_SAM: "South America",
  OWID_OCE: "Oceania",
};

const num = (v) => (v === "" || v == null ? null : Number(v));
const round = (v, d = 0) => (v == null || Number.isNaN(v) ? null : Math.round(v * 10 ** d) / 10 ** d);

function isoWeekStart(dateStr) {
  const d = new Date(dateStr + "T00:00:00Z");
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}

/* ---------- parse OWID ---------- */
const csv = await load(csvArg, OWID_CSV);
const lines = csv.split("\n");
const header = lines[0].split(",");
const col = Object.fromEntries(header.map((h, i) => [h, i]));

const byIso = new Map();
for (let i = 1; i < lines.length; i++) {
  const line = lines[i];
  if (!line) continue;
  // location names may be quoted and contain commas
  const cells = [];
  let cur = "", q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if (ch === "," && !q) { cells.push(cur); cur = ""; }
    else cur += ch;
  }
  cells.push(cur);
  const iso = cells[col.iso_code];
  if (!byIso.has(iso)) byIso.set(iso, []);
  byIso.get(iso).push(cells);
}

const allDates = [...byIso.values()].flat().map((r) => r[col.date]).sort();
const firstDate = allDates[0];
const lastDate = allDates[allDates.length - 1];

const months = [];
{
  const d = new Date(firstDate.slice(0, 7) + "-01T00:00:00Z");
  const end = lastDate.slice(0, 7);
  while (d.toISOString().slice(0, 7) <= end) {
    months.push(d.toISOString().slice(0, 7));
    d.setUTCMonth(d.getUTCMonth() + 1);
  }
}
const weeks = [];
{
  const d = new Date(isoWeekStart(firstDate) + "T00:00:00Z");
  while (d.toISOString().slice(0, 10) <= lastDate) {
    weeks.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 7);
  }
}
const weekIndex = new Map(weeks.map((w, i) => [w, i]));
const monthIndex = new Map(months.map((m, i) => [m, i]));

function lastValue(rows, key) {
  for (let i = rows.length - 1; i >= 0; i--) {
    const v = num(rows[i][col[key]]);
    if (v != null) return v;
  }
  return null;
}

function summarise(iso, rows) {
  rows.sort((a, b) => (a[col.date] < b[col.date] ? -1 : 1));
  const r0 = rows[rows.length - 1];
  const population = lastValue(rows, "population");

  // weekly sums of daily new cases / deaths
  const wc = new Array(weeks.length).fill(0);
  const wd = new Array(weeks.length).fill(0);
  // monthly cumulative snapshots (forward filled)
  const mc = new Array(months.length).fill(null);
  const md = new Array(months.length).fill(null);
  const mv = new Array(months.length).fill(null);
  for (const r of rows) {
    const date = r[col.date];
    const w = weekIndex.get(isoWeekStart(date));
    wc[w] += num(r[col.new_cases]) ?? 0;
    wd[w] += num(r[col.new_deaths]) ?? 0;
    const m = monthIndex.get(date.slice(0, 7));
    const c = num(r[col.total_cases_per_million]);
    const d = num(r[col.total_deaths_per_million]);
    const v = num(r[col.people_vaccinated_per_hundred]);
    if (c != null) mc[m] = c;
    if (d != null) md[m] = d;
    if (v != null) mv[m] = v;
  }
  const ffill = (arr) => {
    let prev = null;
    return arr.map((v) => (v == null ? prev : (prev = v)));
  };

  const cases = lastValue(rows, "total_cases");
  const deaths = lastValue(rows, "total_deaths");

  return {
    summary: {
      iso,
      name: r0[col.location],
      continent: r0[col.continent] || null,
      population,
      cases,
      deaths,
      cpm: round(lastValue(rows, "total_cases_per_million")),
      dpm: round(lastValue(rows, "total_deaths_per_million"), 1),
      cfr: cases && deaths != null ? round((deaths / cases) * 100, 2) : null,
      vaccinations: lastValue(rows, "total_vaccinations"),
      vax: round(lastValue(rows, "people_vaccinated_per_hundred"), 1),
      fullVax: round(lastValue(rows, "people_fully_vaccinated_per_hundred"), 1),
      boosters: round(lastValue(rows, "total_boosters_per_hundred"), 1),
      tests: lastValue(rows, "total_tests"),
      medianAge: round(lastValue(rows, "median_age"), 1),
      lifeExpectancy: round(lastValue(rows, "life_expectancy"), 1),
      gdp: round(lastValue(rows, "gdp_per_capita")),
      hdi: round(lastValue(rows, "human_development_index"), 3),
      excess: round(lastValue(rows, "excess_mortality_cumulative_absolute")),
      firstCase: rows.find((r) => (num(r[col.total_cases]) ?? 0) > 0)?.[col.date] ?? null,
      timeline: {
        cpm: ffill(mc).map((v) => round(v)),
        dpm: ffill(md).map((v) => round(v)),
        vax: ffill(mv).map((v) => round(v)),
      },
    },
    series: {
      cases: wc.map((v) => Math.max(0, Math.round(v))),
      deaths: wd.map((v) => Math.max(0, Math.round(v))),
    },
  };
}

await fs.rm(OUT, { recursive: true, force: true });
await fs.mkdir(path.join(OUT, "series"), { recursive: true });

const countries = [];
const continents = [];
let world = null;
for (const [iso, rows] of byIso) {
  const isAggregate = iso.startsWith("OWID_") && !KEEP_AGGREGATES.has(iso);
  if (isAggregate && iso !== "OWID_WRL" && !CONTINENTS[iso]) continue;
  const { summary, series } = summarise(iso, rows);
  if (!summary.cases) continue;
  await fs.writeFile(path.join(OUT, "series", `${iso}.json`), JSON.stringify(series));
  if (iso === "OWID_WRL") world = summary;
  else if (CONTINENTS[iso]) continents.push({ ...summary, name: CONTINENTS[iso] });
  else countries.push(summary);
}
countries.sort((a, b) => b.cases - a.cases);
continents.sort((a, b) => b.cases - a.cases);

await fs.writeFile(
  path.join(OUT, "summary.json"),
  JSON.stringify({ updated: lastDate, months, weeks, world, continents, countries }),
);
console.log(`✓ ${countries.length} countries · ${weeks.length} weeks · ${months.length} months · last ${lastDate}`);

/* ---------- geometry ---------- */
const owidCodes = new Set(countries.map((c) => c.iso));
const geo = JSON.parse(await load(geoArg, NE_GEOJSON));
for (const f of geo.features) {
  const p = f.properties;
  let iso = GEO_ALIASES[p.ADM0_A3] ?? p.ADM0_A3;
  if (!owidCodes.has(iso) && owidCodes.has(p.ISO_A3)) iso = p.ISO_A3;
  f.properties = { iso, name: p.NAME };
}
geo.features = geo.features.filter((f) => f.properties.iso !== "ATA");

const out = await mapshaper.applyCommands(
  "-i in.json -simplify 18% keep-shapes -clean -o out.json format=topojson quantization=1e5 precision=0.001",
  { "in.json": JSON.stringify(geo) },
);
await fs.writeFile(path.join(OUT, "countries.topo.json"), out["out.json"]);
const unmatched = geo.features.filter((f) => !owidCodes.has(f.properties.iso)).map((f) => f.properties.name);
console.log(`✓ ${geo.features.length} shapes (no data: ${unmatched.join(", ")})`);
