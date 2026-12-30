# Performance Spike Logs

Local play sessions running under `npm run dev` or `npm run preview` write one
PII-free JSON file per session here (`<YYYY-MM-DD>T<HH-MM-SS>Z-<commit7>-<rand6>.json`)
whenever qualifying stutters occur:

- **HUD off (passive):** only investigation-worthy freezes (`≥65 ms` frame, `≥45 ms` CPU, `≥10 ms` shader compile, or `≥20 ms` GPU upload; capped at 15 entries per session).
- **HUD on (`Shift + P`):** richer profiling telemetry (`≥40 ms` frame, `≥25 ms` CPU, `≥5 ms` shader compile, `≥8 ms` GPU upload, or lazy shader links; capped at 40 entries per session).

Each session uses a unique filename to avoid Git merge conflicts. Aggregate all logs with:

```sh
node devtool/perf/analyze.mjs --logs
```
