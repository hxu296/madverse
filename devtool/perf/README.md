# Madverse Performance Devtool (`devtool/perf/`)

Developer performance instrumentation for Madverse with three interfaces over one telemetry core:

1. **Human HUD (`hud.js` + `hud.css`)** — An Apple Metal Performance HUD–styled translucent overlay (`Shift + P` or `?perf=1`) with plain-English budget meters and stutter causes.
2. **Automatic Spike Telemetry (`devtool/perf/logs/`)** — On local `vite dev` / `vite preview`, stutters and glitches are recorded automatically into one unique PII-free JSON file per play session (zero merge conflicts when pushed to GitHub).
3. **Agent & Script Analyzer (`probe.js` + `analyze.mjs`)** — A headless browser API (`window.__madversePerf`) and CLI tool that either profiles live scenes or aggregates all accumulated spike logs in `devtool/perf/logs/`.

## Human Usage (In-Browser HUD)

- **Toggle hotkey:** Press **`Shift + P`** anywhere in the game (ignored when typing in inputs) to cycle **Off → Full → Mini → Off**. Drag the header to reposition.
- **URL parameters:** `?perf=1` opens the HUD on load; `?perflog=0` opts out of automatic local spike log saving for that tab.
- **Default view:**
  - **FPS, frame ms & scrolling graph** with 16.7 ms / 33.3 ms reference lines and highlighted stutter bars.
  - **4 plain-English budget meters:** *GPU Render*, *Game CPU*, *Shaders & Uploads*, and *Scene Complexity*.
  - **Recent Glitches & Stutters:** Adaptive threshold catches dropped frames (60 Hz & 120 Hz), lazy shader compilations, GPU texture/buffer uploads (e.g. ray-tracing BVH map), streaming tile builds, sun shadow rebuilds, and off-frame browser/GC pauses.
  - **Inspect view** (on-demand): lists the top 5 heaviest visible objects/chunks in the current frustum.
  - **Details** (collapsible): per-pass breakdown, CPU phases, loaded map tiles, Ray BVH budget, shader counts, and WebGL memory.
  - **Copy JSON:** copies a full snapshot for bug reports.

## Automatic Per-Session Spike Logs (`devtool/perf/logs/`) & Map Heatmap

- Enabled by default on `localhost` / `127.0.0.1` (`vite dev` and `vite preview`) via `devtool/perf/vite-plugin.mjs` (`POST /__madverse_perf/log`, `GET /__madverse_perf/logs`). Dormant on hosted static deployments and offline `Madverse.html` builds.
- **Two-tier logging policy** to keep repo logs small:
  - **HUD off (passive):** only logs investigation-worthy freezes (`≥65 ms` frame, `≥45 ms` CPU, `≥10 ms` shader compile, or `≥20 ms` GPU upload), burst-coalesced within 3 s and capped at Top 15 (~2–4 KB; no file created if smooth).
  - **HUD on (active profiling):** logs richer telemetry (`≥40 ms` frame, `≥25 ms` CPU, `≥5 ms` shader, `≥8 ms` upload, or lazy shader links), coalesced within 1.5 s and capped at Top 40 (~6–12 KB).
- One file per session (`<YYYY-MM-DD>T<HH-MM-SS>Z-<commit7>-<rand6>.json`) so multiple developers never hit merge conflicts.
- **Campus Map Heatmap (`devtool/perf/heatmap.js`):** When the Performance HUD is turned on (`Shift + P`) and you open the Campus Map (`M`), an aggregated thermal heatmap of all saved `devtool/perf/logs/*.json` + live session spikes overlays the map with clustered `ms · N×` badges and a **Hide/Show** toggle pill. Hidden completely when the HUD is off.
- **Strictly PII-free (safe for GitHub):** records only git commit SHA + dirty flag, broad GPU/OS/resolution/cores/memory, game quality/RT settings, in-game UW–Madison coordinates & area name, and spike timing/render metrics. Never records usernames, nicknames, branch names, room codes, invite links, URLs, IP addresses, or local file paths.

## Agent & Automated Usage

### CLI Analyzer (`devtool/perf/analyze.mjs`)

```sh
# Aggregate all contributed spike logs in devtool/perf/logs/ (no browser needed)
node devtool/perf/analyze.mjs --logs
node devtool/perf/analyze.mjs --logs --json

# Profile live campus spots and print a bottleneck summary
node devtool/perf/analyze.mjs --url http://localhost:4173/ --spots terrace,lakeshore --walk 2

# Bike down Lakeshore Path at High + RT to catch streaming/upload/shader stalls
node devtool/perf/analyze.mjs --spots lakeshore --mode bike --walk 4 --quality high --rt on
```

### Browser API (`window.__madversePerf`)

- `window.__madversePerf.snapshot()` — Rolling metrics, pass timings, shader compile log, streaming state, and spikes.
- `window.__madversePerf.sessionLog()` / `flushLog()` — Accumulated session spike telemetry payload.
- `window.__madversePerf.inspectView(limit = 8)` — On-demand frustum breakdown of heaviest visible chunks.
- `window.__madversePerf.startCapture(label)` / `stopCapture({ includeFrames, inspect })` — Timed capture with percentiles, upload totals, spikes, and automated `findings[]`.
- `window.__madversePerf.setMode('off' | 'compact' | 'full')` / `cycle()`.
