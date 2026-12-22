# Credits

## Meadow — trees

"Realistic Trees Collection" (https://skfb.ly/pDzJR) by Jungle Jim is licensed under Creative Commons Attribution (http://creativecommons.org/licenses/by/4.0/).

Converted from USDZ to GLB for Sky Atmos Engine. Attribution must be retained wherever these models are used or redistributed.

## City scene — realistic Chicago plaza showcase (`showcase/`)

Third-party assets used in the City Showcase. Everything not listed is procedural (made in code) and needs no credit.

### 3D models (CC BY 4.0 — http://creativecommons.org/licenses/by/4.0/)

| Slot | Model | Author | Source |
| --- | --- | --- | --- |
| pickup | "American pickup truck" | local.yany (https://sketchfab.com/local.yany) | https://skfb.ly/oYJup · https://sketchfab.com/3d-models/american-pickup-truck-2a3afc6780614a819fb575fee959b3ab |
| suv | "FADE/SWAT SUV" | David_Holiday (https://sketchfab.com/David_Holiday) | https://skfb.ly/6VQZp · https://sketchfab.com/3d-models/fadeswat-suv-7e874c1e6d474777bd4562d187d93aa9 |
| sedan, taxi | "Ford Focus Sedan" | BHP3D (https://sketchfab.com/BHP3D) | https://skfb.ly/oLwH7 · https://sketchfab.com/3d-models/ford-focus-sedan-9bc5e9e5edd5487f97d8501a22c3c8b5 |
| van | "2003 Chevrolet Express GMC Savana 2500 Cargo Van" | Ddiaz Design (https://sketchfab.com/ddiaz-design) | https://sketchfab.com/3d-models/2003-chevrolet-express-gmc-savana-2500-cargo-van-ed2a0b37a01e4e51ba5b82c35d4a9dae |
| bench | "Free Wooden Park Chair" | rakshigames (https://sketchfab.com/rakshigames) | https://skfb.ly/J9MH |
| street_lamp | "Caltrans streetlight 2" | Streetlights & ETC (https://sketchfab.com/daffyxxcoolxx) | https://skfb.ly/oC6ON |
| trash_bin | "Stylized Garbage Bin" | WillowBoxArt (https://sketchfab.com/willowboxart) | https://skfb.ly/oDVs6 |
| tree_deciduous | "Tree Animate" | Node_λrt (https://sketchfab.com/Node_Art) | https://skfb.ly/oy78T · https://sketchfab.com/3d-models/tree-animate-f0f9eb5e6c104bbb8e1f41c97019e6f2 |
| pack_bldg_01…21 | "Low-poly City Buildings" | smooth998 (https://sketchfab.com/smooth998) | https://skfb.ly/oMrLu |

Notes
- **Van:** it was supplied as "Van game asset" (Sketchfab Free Standard, https://sketchfab.com/3d-models/van-game-asset-2ace7b323f1848f2baa8b706c2e04b7c). The GLB's own embedded metadata (asset.extras) names the model, author, license and source shown above, so the credit follows the file. Check which page you actually downloaded it from. The teal "WD" decal was added in-engine.
- **Tree Animate:** the GLB metadata lists the uploader as "RandyGF". The Sketchfab page for the same model ID credits Node_λrt (@Node_Art), which is used here.
- **Low-poly City Buildings:** used for every skyline and background building (geometry unchanged; materials tuned: full-strength metal/roughness atlas for reflective window glass, tone, haze). Willis Tower, the brick/limestone street fronts and the far-side street wall are procedural.
- Changes made to all models: re-scaled to real-world size, meshes merged per material, materials adjusted for the scene lighting (glass, paint colour variants), and geometry compressed (meshopt). The building pack was split into separate buildings and its ground plane removed. Textures were re-encoded to WebP at ≤2048 px, except the building pack's atlas (full 4096 px) and the tree, whose textures are untouched. The hero van is scaled 1.32× to stand in for the reference's step van; background traffic re-uses the sedan, SUV, pickup and taxi models as GPU instances with varied paint.

### Textures (CC0)

- Plaza paving: "Brown Floor Tiles" — Poly Haven (https://polyhaven.com/a/brown_floor_tiles), CC0. The diffuse, normal and roughness maps were downscaled to 2K. Poly Haven ships no AO map for it, so an AO/cavity map was derived from its displacement map.

## Beach — sand

"Coast Sand 02" by Rob Tuytel (https://polyhaven.com/a/coast_sand_02),
Poly Haven, licensed CC0 (public domain). 4K set fetched from Poly
Haven: Diffuse, Normal_GL, Roughness and AO are the original 4K JPGs
byte-for-byte (md5-verified against the Poly Haven API), sampled as
four separate maps. Displacement is unused. Credit retained
voluntarily; CC0 does not require it.

## Beach — ocean water

The Beach ocean uses the Meadow water model (procedural wave-normal
texture, planar reflection/refraction, fresnel, Beer-Lambert
absorption and sun glint, all generated in-engine; no external
assets). The project owner's blue/gold ocean PBR set, previously
shipped as two packed WebP textures, was removed from the build at
his request to bring the Meadow ocean into Beach.

## Beach — props

"Beach Umbrella" (https://skfb.ly/6SYTu) by stealth86 is licensed under Creative Commons Attribution (http://creativecommons.org/licenses/by/4.0/).

"Beach Chair" (https://skfb.ly/6TZVB) by Akshat is licensed under Creative Commons Attribution (http://creativecommons.org/licenses/by/4.0/).

"Beach Ball (Free Download)" (https://skfb.ly/6ENE8) by Riku_Tatsu is licensed under Creative Commons Attribution (http://creativecommons.org/licenses/by/4.0/).

"Volleyball net (no texture)" (https://skfb.ly/o6NWH) by damien59492 is licensed under Creative Commons Attribution (http://creativecommons.org/licenses/by/4.0/).

"Sand castle from Poly by Google" (https://skfb.ly/6XZ6x) by IronEqual is licensed under Creative Commons Attribution (http://creativecommons.org/licenses/by/4.0/).

"Floaties" (https://skfb.ly/oYCup) by OPREXT is licensed under Creative Commons Attribution (http://creativecommons.org/licenses/by/4.0/).

"Realistic Palm Tree Free" (https://skfb.ly/prWT9) by Next Spring is licensed under Creative Commons Attribution (http://creativecommons.org/licenses/by/4.0/).

All prop models are the original GLB files as supplied, unmodified
(the volleyball net, whose source has no texture, is given vertex-colour
materials at runtime; the palm is loaded once and cloned for its three
placements). Attribution must be retained wherever these models are used
or redistributed.

## House — reused assets & textures

The House scene reuses existing bundled assets from `assets/city/`,
`assets/trees/`, and `assets/bushes/`. All interior/exterior geometry,
furniture, cabinetry, fixtures, and 512 px interior/siding/roof/lawn
textures are procedural (made in code).

- **Paving & road PBR maps (reused from `assets/city/`):**
  - Concrete (`concrete048_2k_*.jpg`): "Concrete048" — ambientCG
    (https://ambientcg.com/a/Concrete048), CC0 1.0 Universal.
  - Asphalt & sidewalk (`american-asphalt_*.jpg`,
    `american-sidewalk_*.jpg`): "American Road" by jimbogies
    (https://sketchfab.com/3d-models/american-road-179a1e6a0a154031a60f300fc73d9dd8),
    CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/). Attribution
    retained from `assets/city/american-road-LICENSE-CREDIT.txt`.
- **Trees & foliage (reused from `assets/trees/` and `assets/bushes/`):**
  - "Realistic Trees Collection" (https://skfb.ly/pDzJR) by Jungle Jim,
    CC BY 4.0 (`assets/trees/realistic/tree_eztree0_large.glb`,
    `tree_eztree1_medium002.glb`). Attribution retained.
  - `island_tree_01.glb`, `island_tree_02.glb`, `tree_small_02.glb`,
    `fir_sapling.glb`, `fern_02.glb` — bundled vegetation GLBs reused
    from the engine's existing `assets/trees/` and `assets/bushes/`
    folders (Poly Haven CC0).

