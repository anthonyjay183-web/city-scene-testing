# Sky Atmos Engine

Interactive 3D scenes sharing one locked atmospheric sky (volumetric
clouds with a direction-dome cache, gradient, sun): **Beach** (default),
**Meadow**, and **City** (the realistic Chicago plaza showcase in
`showcase/`). This folder is a complete, self-contained static site —
import it from GitHub into Google AI Studio (or any tool) and run it as
is; there are no host-specific dependencies and every asset path is
relative.

## Run

From the repo root: `npm start` (serves via `server.js`), or any plain
static server pointed at this folder, e.g.
`python3 -m http.server --directory sky-atmos-engine`. Then open
`index.html`. A real GPU is expected; software WebGL falls back to the
direct sky and analytic water reflection and will be slow.

Scene selection: the Scene button (bottom centre) or `T` cycles
Meadow / Beach / City. Query params: `?scene=beach` (default),
`?scene=meadow`, `?scene=city` (deep-link into the City showcase).
Other useful params: `?cloudcache=0` forces the direct sky (A/B),
`?msaa=0` disables MSAA. Diagnostics: `` ` `` or F9 opens the diag
panel, `B` runs Bench @ locked Q0, `M` opens the manual per-system
toggle panel (the FPS culprit finder).

**City rule:** the City scene/showcase in this repo is preserved as-is.
The 2026-12-21/22 update below changed the Beach scene (plus the shared
sky-cache fix and Bench tooling) and did not overwrite or delete any
City menu entry, showcase file, or City asset.

## Beach update (2026-12-21/22)

Full detail in `CHANGELOG.md`. Headlines:

- **Sky-cache fix (the 20 FPS culprit).** Beach was falling back to the
  direct full-res cloud raymarch while Meadow ran the optimized
  direction-dome cache; the cache could be permanently killed by stray
  GL errors from other scene work. Errors are now drained/isolated to
  the slice render (3 in a row to fail), failure self-heals with timed
  retries, epoch timeouts scale with frame time, and the buffer size
  refreshes every frame. The diag/M panels and Copy Report state the
  sky path: **CACHE** (dome/slices/slice-ms) or **DIRECT** + reason.
  Anthony confirmed ~50 FPS at Bench @ locked Q0 with sky on (60 gate).
- **Manual Bench marker.** Press `M` for per-system on/off toggles with
  live FPS/mean-ms, delta vs the all-on baseline, and Copy Report.
  Closing restores all-on; nothing persists.
- **Coast Sand 02 4K, visibly.** Original Poly Haven 4K JPGs (CC0) as
  four separate maps at full anisotropy, re-graded warm with real tonal
  spread (the earlier pale grade crushed it into ACES highlights), 5 m
  tile + rotated near-camera grain scale, normal strength 0.85, AO 1.3,
  narrow wet band. The M panel prints each sand map's bound size.
- **Meadow ocean + clouds in Beach.** Beach water is Meadow's model:
  procedural wave-normal texture in three flow-aligned layers, planar
  reflection + screen-space refraction alternating every 4 frames,
  Schlick fresnel, dual-lobe sun glint. Clouds were already Meadow's
  exact shared system. Gerstner swell, animated swash/foam/breakers,
  wet-sand band and shoreline-to-horizon separation are preserved.
- **Water ink re-grade (Beach-scoped).** Meadow's river absorption
  (`sigma (2.2,1.35,1.48)`, near-black scatter) read as ink at ocean
  depth. Beach now uses `sigma (3.0, 0.85, 0.55)` (red absorbed first),
  luminous scatter grading pale turquoise shallows to deep blue
  offshore, fresnel reflection floor 0.02 → 0.10, and the planar
  reflection floored with analytic sky. Meadow's own water is untouched.
- **Fog + post-pass preserved.** Anthony's fog update on `main`
  (colour `0x9ab8d4`, density `0.0072`, depth-gated background motion
  blur + coastal-mist post-pass) is kept exactly and reconciled with
  the new water; the post-pass has an M-panel toggle and a Bench phase
  (`beachPost`) so its cost can be priced.
- **Props/palms.** Umbrella, chair, beach ball, volleyball net, sand
  castle, floaties and the realistic palm tree, original GLBs as
  supplied, CC BY 4.0 — credits in `CREDITS.md`, retain them.

### Beach asset layout (broken up, individually pullable)

Every Beach binary asset is broken into base64 text chunks under
`assets/beach/chunks/` — no monolithic bundle and no large binary
files: each chunk is at most 3,030,000 bytes of text (2,250,000 bytes
of original data), so every file can be pulled individually and
nothing approaches GitHub's 50 MB warning / 100 MB reject limits.
`assets/beach/chunks/manifest.json` lists every asset with its
original path, size, SHA-256, MIME type and ordered chunk files;
concatenating the decoded chunks reconstructs the original asset
byte-for-byte. At runtime the chunk loader in `index.html`
(`__skyFetchChunkedAsset`) fetches an asset's chunks, reassembles
them into a Blob/ArrayBuffer (size checked, SHA-256 verified where
`crypto.subtle` is available) and hands the exact original bytes to
the model/texture loaders — a fresh clone/pull runs as-is from any
static server. `MANIFEST.sha256` lists size + SHA-256 for every file
in this folder so a fresh clone/pull can be verified byte-for-byte.

| Original asset | Size (bytes) | Chunks |
| --- | ---: | ---: |
| `assets/beach/palm_tree.glb` | 18,310,496 | 9 |
| `assets/beach/sand_normal_gl_4k.jpg` | 15,867,624 | 8 |
| `assets/beach/sand_diff_4k.jpg` | 10,132,736 | 5 |
| `assets/beach/sand_ao_4k.jpg` | 9,539,784 | 5 |
| `assets/beach/beach_chair.glb` | 7,299,952 | 4 |
| `assets/beach/sand_rough_4k.jpg` | 5,172,282 | 3 |
| `assets/beach/floaties.glb` | 721,652 | 1 |
| `assets/beach/volleyball_net_no_texture.glb` | 649,244 | 1 |
| `assets/beach/beach_umbrella.glb` | 149,800 | 1 |
| `assets/beach/sand_castle_from_poly_by_google.glb` | 85,848 | 1 |
| `assets/beach/beach_ball_free_download.glb` | 60,040 | 1 |

## Credits (required)

"Realistic Trees Collection" (https://skfb.ly/pDzJR) by Jungle Jim is
licensed under Creative Commons Attribution
(http://creativecommons.org/licenses/by/4.0/).

The 7 converted GLBs live in `assets/trees/realistic/` with
`LICENSE-CREDIT.txt`; attribution is also shown in-scene (Trees & Leaves
credit sign/chip + caption) and in `index.html`. Retain it wherever these
models are used or redistributed.

Beach props/palm are CC BY 4.0 and the Coast Sand 02 4K set is CC0 —
full list in `CREDITS.md`.

## Earlier updates (since slim v17 / commit 2dcbe59)

- Realistic Trees Collection (Jungle Jim, CC BY 4.0) test-scene lineup,
  darker rich-green grade, derived PBR normal/roughness/AO, foliage SSS,
  contact AO, soft shadows. Meadow promotion still gated on look
  confirmation + Bench @ Q0.
- All grass is textured 3D blades (near/mid/far eye-math rings,
  tile-recycle): messy bent/snapped/dead/yellowing blades, dry tan/straw
  mix + yellowed tips, anti-crisp desaturation/detail (no blur),
  near-ring + trunk-clump blades cast real shadows.
- Day-1 lighting: canopy/bush/fern warmth+brightness matched to grass,
  hemisphere shadow lift, edge SSS/sky-bleed, per-cluster leaf variation,
  aerial perspective 24-85m, procedural bark fissures, trunk root flare +
  bottom-foot AO, taller trunk grass clumps.
- Stone block: rounded bevel, edge wear, dirt/moss base gradient
  (weathering shader now actually carried onto placed boxes).
- Faint haze treeline/rolling-hill horizon backdrop (visual only;
  authored 124m terrain unchanged, no map expansion).
- Locked daytime sky untouched: slim v14 clouds, 0-100% cover slider,
  gradient, sun.

## City scene → realistic Chicago plaza showcase (2026-12-19)

The City entry in the Scene menu (and the `T` scene hotkey) now opens
`showcase/index.html`: a self-contained build of the realistic Chicago plaza
(UE5 reference match) with its own renderer, so its lighting (ACES, exposure,
sun + soft shadows, sky/env fill, haze, GTAO, wet-road planar reflections,
low grey-blue cumulus) is exactly the standalone build's. A button at the
bottom of the page returns to the engine (Meadow). Meadow is unchanged.
The old in-engine City assets (`assets/city/`) are kept.

Showcase credits (CC BY 4.0 unless noted):
"American pickup truck" by local.yany (https://skfb.ly/oYJup);
"FADE/SWAT SUV" by David_Holiday (https://skfb.ly/6VQZp);
"Ford Focus Sedan" by BHP3D (https://skfb.ly/oLwH7);
"2003 Chevrolet Express GMC Savana 2500 Cargo Van" by Ddiaz Design;
"Free Wooden Park Chair" by rakshigames (https://skfb.ly/J9MH);
"Caltrans streetlight 2" by Streetlights & ETC (https://skfb.ly/oC6ON);
"Stylized Garbage Bin" by WillowBoxArt (https://skfb.ly/oDVs6);
"Tree Animate" by Node_λrt (https://skfb.ly/oy78T);
"Low-poly City Buildings" by smooth998 (https://skfb.ly/oMrLu);
"Brown Floor Tiles" textures, Poly Haven (CC0).
Full list with licences: `CREDITS.md` and `showcase/CREDITS.md`, and the
in-app Credits panel on the showcase page.

## Verification gate

Bench @ locked Q0 Mean-ms holding 60 FPS on the target GPU is the ship
gate for every visual change (Beach measured ~50 FPS after the sky fix,
toward the 60 gate). Software-GL numbers do not verify FPS or final
look; confirm Bench @ Q0 after import, and check the M panel reports
sky **CACHE** in Beach.
