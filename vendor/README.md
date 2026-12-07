# Vendored runtime dependencies

This site loads Three.js, MediaPipe, the hand-landmarker model, and the Cinzel font from this repository. Nothing in the page should request `storage.googleapis.com`, `fonts.googleapis.com`, `fonts.gstatic.com`, `cdn.jsdelivr.net`, or `unpkg.com` at runtime.

Paths below are relative to the site root, so they resolve under the GitHub project-pages base `/gesture-christmas-tree/`.

| Dependency | Version | Location | License |
| --- | --- | --- | --- |
| Three.js | r160 (`0.160.0`) | `vendor/three/build/three.module.js` | MIT (`vendor/three/LICENSE`) |
| Three.js addons used by the scene | r160 | `vendor/three/examples/jsm/` | MIT |
| `@mediapipe/tasks-vision` | `0.10.3` | `vendor/mediapipe/tasks-vision/vision_bundle.js` | Apache-2.0 (`vendor/mediapipe/LICENSE`) |
| MediaPipe vision wasm (SIMD and non-SIMD) | `0.10.3` | `vendor/mediapipe/tasks-vision/wasm/` | Apache-2.0 |
| Hand landmarker model | `float16` / revision `1` | `vendor/mediapipe/models/hand_landmarker.task` | Apache-2.0 |
| Cinzel (latin and latin-ext, weights 400 and 700) | Google Fonts file set v26 | `vendor/fonts/` | SIL OFL 1.1 (`vendor/fonts/OFL.txt`) |

The Three.js addon files included are the ones `js/scene.js` imports, plus their local dependencies:

- `controls/OrbitControls.js`
- `postprocessing/EffectComposer.js`, `RenderPass.js`, `UnrealBloomPass.js`, `ShaderPass.js`, `Pass.js`, `MaskPass.js`
- `shaders/CopyShader.js`, `shaders/LuminosityHighPassShader.js`
- `environments/RoomEnvironment.js`

The hand model was saved from `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`. The page loads `vendor/mediapipe/models/hand_landmarker.task` instead.

`vision_bundle.js` is the npm package's `vision_bundle.mjs` (ESM), renamed to `.js` so GitHub Pages serves it as JavaScript. The source-map comment was removed; the map is not shipped.
