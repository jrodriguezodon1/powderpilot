# PowderPilot

**Know where to ski tomorrow.** PowderPilot compares tomorrow's forecast at six Colorado resorts: Eldora, Winter Park, Copper Mountain, Breckenridge, Vail, and Steamboat.

The home screen ranks all six by a transparent 0–100 Powder Score, even when no favorites have been selected. Search, local favorites, and the full resort detail experience remain available.

## Colorado MVP

Each comparison card shows:

- next 24-hour and next 72-hour snowfall
- wind risk and rain/freezing-level risk
- Powder Score and confidence label
- a short explanation, forecast fetch-completion time, and NWS guidance timestamp when available

Powder Score weights are inspectable in `src/utils/powderScore.ts`: next-24-hour snow 50%, next-72-hour snow 25%, wind 15%, and rain/freezing risk 10%. Missing inputs are handled safely and the score is always clamped to 0–100.

> Weather forecasts are estimates. PowderPilot is not a substitute for official avalanche forecasts, resort operations, road conditions, closures, or your own safety judgment.

## Weather pipeline

PowderPilot uses the existing client-side forecast pipeline:

1. Open-Meteo multi-model averaging (GFS, ECMWF, HRRR for US resorts)
2. temperature-dependent snow-liquid ratio adjusted for humidity and wind
3. elevation-aware freezing-level rain/snow split
4. optional NWS Weather.gov snowfall blending for US resorts

Source timestamps and provider attribution are shown in the product UI.

## Development

```bash
bun install
bun run dev
bun test
bun run typecheck
bun run lint
bun run build
```

Optional API configuration:

```bash
VITE_OPEN_METEO_BASE_URL=https://api.open-meteo.com/v1
VITE_SOURCE_URL=https://github.com/your-org/powderpilot
```

PowderPilot is a noncommercial prototype. The public Open-Meteo endpoint above is its development fallback. Monetization requires an appropriate Open-Meteo commercial API plan/license and `VITE_OPEN_METEO_BASE_URL` set to the licensed paid customer endpoint (or another properly licensed provider).

`VITE_SOURCE_URL` is optional and must identify the actual PowderPilot source repository for the deployment. When it is unset, the UI hides the distinct “View Source” link and shows Pow.fyi only as upstream fork attribution.

## Scope

This MVP intentionally has no backend, authentication, payment, maps, radar, or native app. Favorites stay in local browser storage.

## Attribution

Weather data: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0) and [NWS Weather.gov](https://www.weather.gov/documentation/services-web-api) (public domain). Models include GFS, ECMWF, and HRRR.

PowderPilot is an MIT-licensed fork of the [upstream Pow.fyi project](https://github.com/Ofekw/pow.fyi). That link is upstream attribution, not the PowderPilot deployment's source repository. Configure the latter with `VITE_SOURCE_URL` when one exists. Original project attribution and the MIT license are preserved.

## License

[MIT](LICENSE)
