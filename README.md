# Sansara

**Live demo: [spaceman619.github.io/Sansara](https://spaceman619.github.io/Sansara/)** · opens in any desktop browser, no install

[![Sansara home page](assets/screenshots/home.jpg)](https://spaceman619.github.io/Sansara/)

Sansara is a browser-based collection of small, walkable 3D realities. It is built around a simple promise: enter a place, look around, and let the atmosphere do the talking.

**Current release: v0.6.0 — Dream a world**

[Open the live build](https://spaceman619.github.io/Sansara/) · [Project Future](https://projectfuture.co.za)

## What is here

`rooms.html` is the main experience. Hold **Tab** to open the world selector, use **← / →** to move between cards, and release **Tab** to enter the selected room. Mouse selection works when the selector is opened with the pointer. **WASD** moves, **Shift** runs, **Space** jumps, and the mouse looks around after the scene has focus. In Dark Snow, hold **Space** or the right mouse button to accelerate into snow-surf mode; **F1** opens its complete renderer settings.

The selector, loading screen, and world-to-world transition share one short blue-and-white atmosphere loop. The goal is continuity: changing realities should feel like one gesture, not a page change.

### The worlds

| Place | Character | Notes |
| --- | --- | --- |
| **Dune** | Yes | Procedural desert village built from a height-profiled terrain and modular houses. |
| **Dark Snow** | Yes | The Babylon/WebGPU reality-lab fork: procedural terrain, a low sun, cascaded shadows, atmospheric LUTs, deformation, and a complete settings console. |
| **Level 0** | Yes | Procedural yellow office maze with generated materials and localised lights. |
| **The Lobby** | Yes | Artist-made baked scene with inferred floor and wall collision. |
| **The Room** | Yes | Afternoon liminal room; available in the local build. |
| **The Pool** | Yes | Cycles-baked pool room rendered mostly unlit so the bounce lighting survives. |
| **The Hill** | Yes | Dreamcore landscape with live atmospheric lighting. |
| **Pale Horizon** | No (aircraft) | Babylon/WebGPU flight study with full flight physics beneath a low, pale sun. |
| **Dream a world** | Yes | Describe a place in a sentence. Claude plans it as a structured world plan, and Sansara builds it procedurally. |

`rooms.html` hides locally restricted scenes from the hosted build while keeping them available for local development.

### Dream a world

The last card in the selector asks for a sentence, such as "a frozen lake at dusk with pine trees". The page sends it to a small serverless function, `api/dream.js`, which asks Claude (`claude-opus-5-5`) for a world plan using structured outputs. The plan can only use Sansara's own vocabulary: six terrain shapes, a palette, the sun's height, direction and colour, fog, up to six kinds of scenery from the Kenney nature kit, and one kind of weather. The browser checks the plan again (`app/dream/spec.js`) and `app/rooms/dream.js` turns it into a walkable world with matching collision. **Copy link** puts the plan in the URL, so a dreamed place can be shared without calling Claude again.

The API key stays on the server. Where no dream service is running, such as on the GitHub Pages mirror, the dialog says so and offers three hand-written sample plans instead.

`viewer.html` is the animation test bench. It loads the same avatar and exposes the current clips without the world controller around them.

## Why the project feels the way it does

- **Quiet interface:** one clear action, short copy, and transitions that do not compete with the worlds.
- **Soft reality:** pale glass, blue-white motion, serif and script typography, and restrained contrast create a dreamlike threshold.
- **Immediate movement:** acceleration, deceleration, jump anticipation, landing hold, camera follow, and animation playback are tuned together rather than as separate sliders.
- **Accessible 3D:** the experience stays on the web so the first step is a link, not an engine install.

## Run it locally

The worlds run from any static server. `npm start` serves the site and the dream service together:

```bash
npm install                         # only needed for Dream a world
export ANTHROPIC_API_KEY=sk-ant-…   # your own key from console.anthropic.com
npm start
```

Then open <http://127.0.0.1:8642/>. Without a key everything else works, and Dream a world falls back to its sample plans. `npm run start:static` is the old Python static server, and `npm test` runs the selector and dream tests.

## Deploy

GitHub Pages keeps serving the static site, and it never sleeps. For Dream a world, import the repository into Vercel (no build step, `vercel.json` is included) and add `ANTHROPIC_API_KEY` under **Project Settings → Environment Variables**. Optional settings:

- `SANSARA_DREAM_MODEL` changes the model (default `claude-opus-5-5`).
- `SANSARA_DREAM_RATE` sets how many dreams one visitor can ask for in ten minutes (default 8).
- `SANSARA_ALLOWED_ORIGINS` lists other sites allowed to call the function, comma separated (default `https://spaceman619.github.io`).

To let the GitHub Pages copy use the Vercel function, put the function's full address in the `sansara-dream-api` meta tag at the top of `rooms.html`. Set a monthly spend limit on the Anthropic account before sharing the link widely.

## Development notes

The project remains mostly plain static HTML, ES modules, Three.js, and a small set of scene modules in `app/rooms/`. Dark Snow's Babylon/WebGPU source is compiled into the same deployable site with one command: `npm run build`.

- `rooms.html` owns the shared controller, selector, loading states, dev mode, FPS tracker, and scene handoff.
- `app/rooms/dune.js` and `app/rooms/level0.js` generate procedural environments.
- `app/rooms/dream.js` builds a world from a Claude world plan; `app/dream/` holds the plan format, the dialog and the share-link state, and `server/dream.js` is the Claude call shared by `api/dream.js` (Vercel) and `server.mjs` (local).
- `experiments/dark-snow/` is the complete MIT-licensed Snowflow fork used by the Dark Snow selector card. Its built entrypoint includes the WebGPU renderer, settings overlay, performance graph, post chain, character, terrain deformation, and spells.
- `scripts/bake_lighting.py` bakes Cycles lighting into scene textures for rooms that need a fixed atmosphere.
- `scripts/inplace_root_motion.py` removes unwanted horizontal root travel from animation exports.
- `scripts/assemble_houses.py` builds the Dune village from modular pieces.
- `docs/pipeline.md` records the asset and rigging pipeline.
- `docs/world-rendering-playbook.md` records the performance, terrain and acceptance rules shared by every world.

Type **dev** in a room to open the development panel. It exposes movement, camera, lighting, fog, exposure, asset quality, and character scale. The panel is deliberately absent from normal play.

## Animation

The current avatar includes `Idle`, `HappyIdle`, `Walk`, `Run`, `Jump`, `Land`, `Dance`, and `Moonwalk`. Grounding offsets are sampled from skinned vertices, jump and land inherit the calibrated grounded offset, and animation rate follows authored stride data where available.

The next locomotion pass will use the **Universal Animation Library** from [Quaternius](https://quaternius.itch.io/universal-animation-library). Its CC0 license makes it suitable for personal, educational, and commercial work; the project will keep the source credit visible in the asset notes.

## Credits and licensing

- Environment kits: [Kenney](https://kenney.nl), CC0.
- Backrooms VR: [carlcapu9](https://sketchfab.com/carlcapu9), CC Attribution.
- VR Liminal Room: [abhayexe](https://sketchfab.com/3d-models/vr-liminal-room-baked-826fc238e9d443c9b801e35cc831ff14), Sketchfab Standard.
- Pool room: [gatgat](https://sketchfab.com/3d-models/liminal-pool-room-13ab767a3b8d409a8a3cf31fff76d62b), CC Attribution.
- Dreamcore landscape: [CatLoveCheese](https://sketchfab.com/3d-models/dreamcore-liminal-space-875b0005014d4b42bf1e9b2ff53ed4c4), CC Attribution.
- Character mesh: [mint.gg](https://mint.gg).
- Current animation clips: [Mixamo](https://www.mixamo.com).
- Upcoming animation library: [Quaternius](https://quaternius.itch.io/universal-animation-library), CC0; special thanks to [Gonzalo Furnier](https://x.com/Gonzalo_Anim).
- Landing atmosphere video: [Gasendra Jr.](https://www.youtube.com/watch?v=e1AHGiHaeJc).
- Procedural rendering reference: [Snowflow Demo](https://github.com/Noniv/snowflow_demo) by Noniv, MIT licensed. Dune 2.0 ports its material, atmosphere, and persistent-deformation ideas into Sansara’s Three.js runtime; the source remains an independent WebGPU/Babylon reference.

Project code is MIT licensed. Third-party assets retain their own licenses.

## Direction

Sansara is a prototype for accessible, authored spaces first. The longer-term direction is documented outside the codebase in the local **Sansaara Future Plan** folder: a design direction, a technical path toward photoreal browser scenes, and a staged roadmap for turning the demo into a world-model playground without losing its restraint.
