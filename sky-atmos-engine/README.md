# Sky Atmos Engine — GitHub update package (2026-12-17)

Separate copy prepared for `anthonyjay183-web/game-engine-builds/sky-atmos-engine/`.
The live Muse Space was not modified by packaging; replace the repo's
`sky-atmos-engine/` folder contents with this folder to sync, then import
from GitHub into Google AI Studio as before.

## Credits (required)

"Realistic Trees Collection" (https://skfb.ly/pDzJR) by Jungle Jim is
licensed under Creative Commons Attribution
(http://creativecommons.org/licenses/by/4.0/).

The 7 converted GLBs live in `assets/trees/realistic/` with
`LICENSE-CREDIT.txt`; attribution is also shown in-scene (Trees & Leaves
credit sign/chip + caption) and in `index.html`. Retain it wherever these
models are used or redistributed.

## What's in this update (since slim v17 / commit 2dcbe59)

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
gate for every visual change. Audit-environment (software GL) numbers do
not verify FPS or final look; confirm Bench @ Q0 after import.
