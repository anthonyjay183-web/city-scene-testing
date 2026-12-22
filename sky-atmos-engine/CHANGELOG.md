# Changelog — Sky Atmos Engine

## Beach post-pass fix & House scene (scene 4 of 10), 2026-12-22

Preserves `City`/`showcase`, `Meadow`, all existing credits, and fog
(`0x9ab8d4` / `0.0072`).

### Beach post-pass fix (`index.html`)

- **Root cause:** Fixing the prior `floor()`/`multiplyScalar()` crash in
  `beachPost` re-activated the depth-blur post-pass while `perf.post`
  defaulted to `true`. Its cloned `DepthTexture` (`bpRT.texture.clone()`),
  inverted `linearZ(d)` formula (`1.0 - d`), and aggressive `0.0145` blur /
  `0.54` mist mix smeared the entire Beach frame into gray-blue mush.
- **Fix:** Defaulted `beachPost.enabled = false` and `perf.post = false`
  so Beach renders crisply out of the box (4K rippled sand, surging foam
  waves, sun glint path, sky/clouds, props). Corrected `linearZ(d)` to
  the standard WebGL NDC formula and softened blur/mist values for
  optional manual testing in the `M` panel.

### House scene (`?scene=house`, `assets/house/*`, `assets/app.js`, `index.html`)

- **Engine integration:** Added House to the Scene menu, `T`-key cycle
  (`Meadow / Beach / City / House`), updated stale footer tooltip, added
  six camera presets (`Exterior front`, `Backyard`, `Living room`,
  `Kitchen`, `Bedroom`, `Bathroom`), isolated GLB vegetation placement
  with working procedural fallbacks (fixing `src.clone is not a function`
  and stopping retry/console spam), and added additive
  `window.__SKY_THREE__` exports in `assets/app.js` (`PMREM`, `RoomEnv`,
  `SpotLight`, `DirLight`, `HemiLight`, `PointLight`, `Cylinder`,
  `Sphere`, `Torus`, `Physical`, `InstancedMesh`).
- **Realism & IBL/PBR pass:**
  - Dedicated `PMREMGenerator` + `RoomEnvironment` environment map applied
    exclusively to House materials (`applyHouseEnv()`), restoring crisp
    reflections on mirrors, glass, brass, stainless steel, quartz, and
    Carrara marble without changing `scene.environment` for other scenes.
  - Upgraded 512 px procedural PBR textures (shingles, siding, cohesive
    limestone ledgestone, oak, quartz, subway tile, Carrara marble,
    cedar, walnut, zero-stripe natural lawn, quilted waffle linen,
    bouclé, silvered mirror) plus async real photographic PBR maps reused
    from `assets/city/` (`concrete048_2k_*.jpg`, `american-sidewalk_*.jpg`,
    `american-asphalt_*.jpg`).
  - Exterior upgrades: individual cedar privacy fence pickets with real
    gaps and cap rails, louvered shutters, beadboard porch ceiling, coir
    mat, brass plaque, backyard deck & dining under a cedar pergola with
    draped Edison string lights, stone pavers, and Poly Haven / Jungle
    Jim framing trees & ferns.
  - Interior upgrades: warm `2700K` lighting vs cool sky window bounce
    fills, baked corner AO & sun floor patches, Shaker cabinet reveals &
    brass pulls, stainless sink, French-door fridge, espresso station,
    waterfall island with cognac leather barstools, fireplace tools &
    woven throw basket, tufted bedroom bench, curved arching corner
    botanical plant (replacing blob foliage), flipped Bathroom navy
    vanity Shaker doors, walnut tub caddy, rolled towels, brass shower
    pull, and trimmed porch/cross-gable roofs clear of the Bedroom
    ceiling.

## Beach update, 2026-12-21/22

Published from yesterday's Beach work so it can be pulled from GitHub
(e.g. into Google AI Studio) as a complete, self-contained snapshot.
Base: `main` at the fog update (`9b3711e`), preserved (see Fog below).
**Only the Beach scene was updated** (plus the shared sky-cache fix and
Bench tooling, which do not break Meadow/City). The City scene,
showcase, menu entry, `?scene=city` deep-link and City assets are
untouched; Meadow's water/sky look is unchanged.

### Sky-cache fix — the Beach 20 FPS culprit

Anthony found it with the manual panel: turning the sky off restored
50+ FPS from 20 at Bench @ locked Q0 — the PBR textures were never the
problem. Beach was running the direct full-res cloud raymarch while
Meadow ran the optimized direction-dome cache. The cache is shared
code (`assets/app.js`); Beach could knock it out or never engage it:

- The dome-swap/periodic checks read the global GL error queue, so any
  stray error from other scene work permanently disabled the cache for
  the session. Now errors are drained before each slice render, only
  slice-attributed errors count (3 in a row to fail), and failure
  self-heals with a timed retry (backoff) instead of permanent direct.
- Epoch/stale timeouts were a fixed 1.2 s: at slow frame times an
  epoch reset before completing, and the direct sky shown meanwhile
  kept frames slow. Timeouts now scale with measured frame time.
- The drawing-buffer size feeding dome resolution was only refreshed
  inside the Meadow water-pass block, so Beach kept a stale/zero size.
  It now refreshes every frame in every scene.
- Diag apply reads live cache eligibility instead of a boot-time
  snapshot. The M panel and Copy Report state the sky path — **CACHE**
  with dome/slices/slice-ms, or **DIRECT** plus the reason — so the
  sky toggle delta is provable on the real GPU.
- Locked sky look untouched: clouds, 0–100% cover slider (40% scattered
  default), gradient, sun, composite formulae identical.

Anthony confirmed ~50 FPS at Bench @ locked Q0 with sky on (60 gate).

### Manual Bench marker (press M)

Per-system on/off toggles with live FPS/mean-ms, delta vs the all-on
baseline, draw calls/triangles/GPU texture counts, All On / All Off /
Reset, and Copy Report. Closing restores all-on; nothing persists.
Toggles cover Beach water layers (shallow, disc, foam, animation,
detail, planar reflection/refraction), sand/props/palms, the Beach
post-pass, shared sky/shadows/ACES/UI, and Meadow systems. Bench @
locked Q0 also gained Beach phases (water, shallow, disc, foam,
animation frozen, detail, sand detail, sand, props, palms, post-pass)
so base vs foam vs animation vs post cost is measured on the real GPU;
Beach phases are skipped in Meadow so its bench history is unchanged.

### Coast Sand 02 4K — visible again

The four Coast Sand 02 maps (Rob Tuytel, Poly Haven, CC0) ship as the
original 4K JPGs byte-for-byte, four separate files/maps at full
anisotropy. They were loaded all along but crushed invisible: the
earlier pale grade (×1.42 lift + 38% desaturation) pushed albedo into
ACES highlight crush, normal strength 0.45 over-softened relief, and a
15 m tile mip-averaged the grain flat. Fix (shader/material only):

- Dry grade rebalanced to warm sand with real tonal spread, blending
  through the narrow wet band to a brighter underwater bed; dim wet
  sheen retained. Neither dark/rocky nor washed white.
- Tile 15 m → 5 m with rotated breakup + macro noise, plus a rotated
  ~1.8 m near-camera grain detail scale, distance-faded.
- Normal strength 0.45 → 0.85, AO intensity 1.3, sand castle retinted.
- M panel + Copy Report print each sand map's bound size
  (diff/normal/rough/AO at 4096×4096, or FAILED).

Anthony confirmed the sand is back.

### Meadow ocean + clouds into Beach

- **Clouds:** already Meadow's exact shared system (same volumetric
  shader, weather/volume textures, 40% cover default, dome CACHE
  path). Beach-only differences kept deliberately: low sun over the
  ocean horizon and coastal fog, so the sun disc, glitter path and
  sand lighting stay as authored. Clouds now also reflect in the
  water via the planar pass.
- **Ocean:** Meadow's river-water model ported — procedural
  wave-normal texture in three flow-aligned layers (0.48/0.34/0.24,
  slope 0.24), planar reflection + screen-space refraction targets
  alternating every 4 frames at Meadow's 0.58×/0.42× buffer sizing
  (caps 1216×684 / 896×504), Schlick fresnel, Beer–Lambert
  absorption/scatter, dual-lobe sun glint (pow900 ×6 + pow60 ×0.10).
  Ocean-scale adaptations: shoreward flow, normal-flatten/glint-fade
  distances, reflection camera far plane kept so the sky/cloud
  composite reflects exactly. Analytic sky reflection + bed colour
  remain the fallback (software GL, pass failure, M toggles).
- Preserved on top: Gerstner swell, animated swash/foam/breakers,
  wet-sand band, 4K sand, props/palms/credits, shoreline-to-horizon
  disc, horizon haze, Beach default, sky CACHE path.
- The previous blue/gold ocean PBR maps are no longer sampled and are
  not in this publish (no dead weight).

### Water ink re-grade (Beach-scoped)

Meadow's river absorption killed the sandy bed within ~1 m and its
scatter colour is near-black, so deep water simulated around display
RGB (23, 65, 53) — ink. Beach-scoped retune, Meadow's own water
untouched, Meadow ocean system and clouds kept:

- Absorption `sigma (2.2, 1.35, 1.48)` → `(3.0, 0.85, 0.55)`: red
  absorbed first, green/blue carry, like real seawater.
- Luminous scatter `mix((0.04,0.19,0.26), (0.012,0.07,0.34),
  smoothstep(0.2, 2.0, depth))` grading pale turquoise shallows to
  deep blue offshore; bed term tinted `(0.60, 0.735, 0.90)`.
- Fresnel reflection floor 0.02 → 0.10
  (`gReflWeight = clamp(0.10 + gFresnel * 0.86, 0.0, 0.96)`), planar
  reflection floored with analytic sky so dark cloud bottoms cannot
  pull it back to ink.
- Simulated: shallows pale turquoise, mid water bright blue-green,
  offshore luminous blue, horizon hazed; no near-black. Foam/swash/
  breaker separation untouched. Cost-neutral (same passes/textures).

### Fog + post-pass (preserved from `main`, reconciled)

Anthony's fog update already on `main` (`9b3711e`) is preserved
exactly on top of the new Beach: fog colour `0x9ab8d4`, density
`0.0072` (shared water/sand uniforms and `scene.fog`), plus the
depth-gated background motion-blur + coastal-mist post-pass. Conflict
resolved: the Space work predated that commit and still carried the
old fog (`0x799fcc` / `0.0022`); the published Beach takes Anthony's
values, so the turquoise-to-deep-blue water grade sits under his
paler, denser coastal fog/mist rather than overwriting it. The
post-pass wraps only the main Beach render (planar water passes
render to targets and pass through untouched), fails safe to direct
render, and is priceable via the M-panel toggle / `beachPost` Bench
phase. Note the density is ~3.3× the old value, so the horizon hazes
much earlier — that is the authored look from `9b3711e`; toggle the
post-pass off in `M` to A/B it.

### Props, palms, credits

Umbrella (stealth86), chair (Akshat), beach ball (Riku_Tatsu),
volleyball net (damien59492), sand castle (IronEqual), floaties
(OPREXT), realistic palm tree (Next Spring) — all CC BY 4.0, original
GLBs as supplied, credits in `CREDITS.md` and retained. The palm is
loaded once and cloned for its three placements; the net (no source
texture) gets vertex-colour materials at runtime.

### Asset layout / sizes

Beach assets are broken up as separate, individually pullable files
under `assets/beach/` (4 sand maps + 7 prop/palm GLBs). No file
approaches GitHub limits — largest `palm_tree.glb` 18,310,496 bytes,
then `sand_normal_gl_4k.jpg` 15,867,624; everything is under the
25 MB preference and the 50 MB warning / 100 MB reject caps, so
nothing is chunked and no reassembly loader is needed. Total Beach
assets: 67,989,958 bytes. `MANIFEST.sha256` covers every file in
`sky-atmos-engine/` (size + SHA-256) for fresh-clone verification.

### Run / verify

Repo root `npm start`, or any static server on this folder; open
`index.html` (`?scene=beach|meadow|city`, default Beach). Check:
Bench @ locked Q0 in Beach holding ~50 FPS toward the 60 gate, M
panel reporting sky **CACHE** and 4096×4096 sand maps, water reading
turquoise-to-deep-blue (not ink) under the preserved fog, and City
still opening the showcase from the Scene menu / `?scene=city`.
