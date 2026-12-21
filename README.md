# Pandemic Atlas — COVID-19 World Map

An interactive 3D globe of the COVID-19 pandemic. It shows cases, deaths and vaccinations for 230+ countries, month by month, from January 2020 to August 2024.

**[covid-19-map.sinanozturk.dev](https://covid-19-map.sinanozturk.dev)**

![Pandemic Atlas](.github/preview.jpg)

## Features

- **Realistic globe.** NASA Blue Marble satellite imagery drawn with MapLibre GL. Each country is tinted by where it ranks that month, so the imagery stays visible.
- **Time travel.** Scrub or play through 56 months of the pandemic. The globe, world total and country card update together.
- **Three lenses.** Cases per million, deaths per million and vaccination coverage.
- **Country dossiers.** Weekly case and death curves, case fatality, vaccination progress and demographic context for each country.
- **Command search** with <kbd>⌘K</kbd> / <kbd>/</kbd>.
- **Keyboard shortcuts.** <kbd>Space</kbd> plays the timeline, <kbd>←</kbd>/<kbd>→</kbd> step through months and <kbd>1</kbd>–<kbd>3</kbd> switch metrics.
- **Shareable URLs.** For example `?country=TUR&metric=dpm&month=2021-04`.
- Fully static and responsive, with reduced-motion support.

## Stack

Next.js 16 (static export) · React 19 · Tailwind CSS 4 · MapLibre GL 6 · Motion

## Data

- [Our World in Data — COVID-19 dataset](https://github.com/owid/covid-19-data). OWID archived it in August 2024, so this is its final release.
- [Natural Earth](https://www.naturalearthdata.com/) 1:50m country boundaries.

All data is preprocessed into `public/data`. The only runtime request outside the site is for the globe imagery, which comes from [NASA GIBS](https://www.earthdata.nasa.gov/data/tools/gibs) and needs no API key. To regenerate it, run:

```sh
npm run data
```

## Development

```sh
npm install
npm run dev
```

`npm run build` writes a static site to `out/`, which any static host can serve, Vercel included.

## License

MIT. The data is © Our World in Data (CC BY 4.0) and Natural Earth (public domain). The globe imagery is NASA Blue Marble (public domain).
