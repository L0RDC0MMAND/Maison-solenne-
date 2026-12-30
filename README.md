# Nigeria National Grid — Educational GIS & 3D SCADA Atlas

An interactive educational web application exploring Nigeria's national electricity grid using real WGS84 coordinates, a four-tier directed power-flow schema, progressive learning modules, and an embedded 3D facility asset viewer.

## Features

- **Real Topographic GIS Map (`src/components/NigeriaGeoMap.tsx`)**:
  - Defaults to **OpenTopoMap (`Terrain`)** with elevation contours, physical relief, road networks, rivers, and city/state labels.
  - Built-in GPU basemap switcher: **`Terrain` | `Map` (OpenStreetMap) | `Satellite` (Esri) | `Dark` (Offline Vector)**.
  - Distinct voltage layers with one-click isolation: **330 kV** (solid crimson), **132 kV** (dashed royal blue), **33 kV** (dotted emerald), and **orange GenCo** markers.
  - True WGS84 great-circle geodesic paths (`src/utils/geoPath.ts`) passing through every recorded GIS waypoint, with live on-cable load labels and flow-proportional line thickness & pulse speed.
- **Interactive 3D Facility Asset Viewer (`src/components/Facility3DViewer.tsx`)**:
  - Clicking any substation, GenCo, or injection pad opens a dedicated right-hand **Component Inspector** (`src/components/ComponentInspector.tsx`) featuring tailored 3D equipment (`DAM`, `HG-1..n`, `GT-1..n`, `T1..n`, `BUS A/B`, `CT/CVT`, SF6 circuit breakers, MV switchgear, and RTU control house).
  - Camera presets (`Iso 3D`, `Tx Bay` / `Gen Hall`, `Switchgear`, `Plan`), floating asset labels, `Night` lighting toggle, clickable asset chips, and `Expand` fullscreen modal.
- **Four-Tier Power-Flow Schema (`src/data/gridSchema.ts`)**:
  - `generation` (13 GenCos) → `transmission-330` (22 hubs) → `transmission-132` (26 substations) → `distribution-33` (15 DisCo injection pads), validated across all 85 corridors with zero orphan edges.
- **Active Learning Modules (`src/data/gridLessons.ts`, `src/components/GuidedCalloutBanner.tsx`, `src/components/EducationDrawer.tsx`)**:
  - 4 progressive chapters / 13 modules sequenced from national macro scale down to individual facilities.
  - Every module uses direct 3-part storytelling (**On the map**, **Physical dynamic**, **Why it matters**), an interactive on-map callout banner with one-click actions, a synced step checklist, and a **Quick Check** comprehension card with mastery tracking.
- **Compact Panoramic Layout (`src/App.tsx`, `src/components/BottomMetricCards.tsx`)**:
  - Full-width map by default with collapsible **`Controls`**, **`Inspector`**, **`Guide`**, and **`Modules`** toggles plus 5 slim live summary metric cards.

---

## Optional Live Telemetry Integration

> **Note:** Live telemetry is **strictly optional**. The interface and all 13 learning modules can run entirely without live telemetry data.

### How Modules Integrate With Telemetry
- **Decoupled core data:** All geography, equipment counts, voltage tiers, capacities, and topology live in the static dataset (`src/data/nigeriaGridDataset.json`) and schema (`src/data/gridSchema.ts`).
- **Optional module presets:** In `src/data/gridLessons.ts`, `GridLesson.scenario?: TelemetryScenario` is optional. Every module's narrative (`onMap`, `physicalDynamic`, `whyItMatters`), interactive steps, formulas, and Quick Check work regardless of whether a telemetry stream is active.
- **Built-in simulation is optional:** `src/data/telemetryEngine.ts` provides a *simulated* SCADA feed (`normal` / `peak` / `stress`) for educational demonstration only — no external SCADA backend or WebSocket is required.

### Running Without Live Telemetry Data
You can run the app in static/offline telemetry mode in any of these ways:
1. **Pause the feed in the UI:** Open **`Controls` → `Operating Scenario`** and click **`Pause Feed`**. All maps, 3D assets, layer filters, schema diagrams, and learning modules remain fully interactive against the static baseline snapshot.
2. **Disable auto-play in code:** In `src/App.tsx`, change:
   ```ts
   const [isPlaying, setIsPlaying] = useState(true);
   ```
   to:
   ```ts
   const [isPlaying, setIsPlaying] = useState(false);
   ```
   This stops the periodic `setInterval` updates while keeping baseline static values from `computeTelemetrySnapshot(0, 'normal')` available to visual components.
3. **Swap in a real SCADA feed later (optional):** Replace the `computeTelemetrySnapshot` call inside `src/App.tsx` with data matching the `GridTelemetrySnapshot` interface in `src/data/telemetryEngine.ts`.

---

## Local Development

```bash
npm install
npm run dev
```

### Build & Lint

```bash
npm run build
npm run lint
```

### Production Preview

```bash
npm start
```

Serves `dist/` via `server.mjs` on `process.env.PORT || 8080`.
