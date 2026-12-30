# The Astral Room — v0.1 prototype test report

**Tested:** 2026-12-30, Linux x86-64 hosted workspace, Python static HTTP server, Chrome for Testing headless shell 131.0.6778.33 using ANGLE/SwiftShader software WebGL, Playwright. The subpath was `http://127.0.0.1:8000/astral-exhibit/`. Desktop viewport: 1440 × 900. Emulated touch mobile portrait: 390 × 844 CSS pixels at device scale factor 2; landscape: 844 × 390. No actual physical mobile hardware was used.

## Results

| Check | Outcome |
| --- | --- |
| Static HTTP entry and relative subpath loading | Pass; no HTTP errors or uncaught JS errors during ordinary desktop flow |
| Lazy startup of the WebGL gallery | Pass |
| 12 unique valid artwork records and local WebP files | Pass; 4 slots per wall, 3 walls; landscape, square, portrait images |
| Visual proportions, charcoal walls, warm wall washes, bench | Pass visually inspected in desktop and mobile screenshots |
| 3D raycast selection | Pass; clicked a back-wall work directly from spawn |
| Inspection dialog, previous/next, Escape, focus restore | Pass |
| Image presentation including tall portrait | Pass; image bounds verified within image region, separate from footer |
| Desktop walking, mouse drag-look, Q/E turning | Pass |
| Collision with bench and outer perimeter | Pass; direct test of camera/control module, bounds and blur reset |
| Touch movement pad, swipe-look | Pass using Chromium touch emulation |
| Touch tap selection | Pass using Chromium emulation |
| Mobile landscape resize | Pass; canvas matched 844 × 390 CSS pixels |
| 2D mode, 12 cards, 3D/2D switch, exit | Pass |
| JSON-only edited title, artist and artwork path | Pass, using a controlled substituted JSON response |
| Missing artwork image | Pass, intentional 404 case; 2D and 3D remain usable and inspection reports unavailable |
| WebGL disabled | Pass; automatic 2D fallback |
| WebGL context loss | Pass; automatic 2D fallback |
| Local sandboxed iframe | Pass; script, WebGL room and 2D opened with same-origin and popup permissions |
| Reduced-motion setting | Pass for emulated mobile entry and tap; no camera bob/easing or UI animations |
| Current GitHub Pages live URL | Not tested; no repository URL/access/authorization supplied |
| Actual Google Sites embed | Not tested; no site modification or publishing performed |
| Firefox, Safari, physical iOS/Android, assistive technology | Not tested; required before v1.0 |
| Real photography, final colors and metadata | Not tested; placeholders only |

## Transfer and performance

Chromium Resource Timing measured **47,208 bytes** of encoded resources before 3D entry and **1,773,227 bytes** after the ordinary 3D and 2D navigation sequence, including the vendored Three.js module and 12 placeholder pictures. This is approximately 1.77 MB, below the 8 MB prototype target with the bundled illustration content. It is not a prediction of the transfer after replacing the artwork.

A preliminary continuously-rendered room test in software WebGL measured approximately 10 requestAnimationFrame callbacks per second (19 over 1.874 seconds). This is not a hardware desktop or mobile GPU result. The final implementation was then optimized to render only when the camera changes or the viewport is resized; the complete ordinary interaction smoke suite was rerun after this change. The 60 FPS desktop and 30–60 FPS mobile targets have **not** been verified on representative hardware. Confirm on real phones, Safari and desktop GPU browsers before release.

## Run the optional smoke test

Run the site at the repository subpath as shown in README. Install Playwright separately in a test environment and ensure Chromium is available. The smoke script can be run using:

```sh
BASE_URL=http://127.0.0.1:8000/astral-exhibit/ node astral-exhibit/tests/smoke.cjs
```

Set `PLAYWRIGHT_PATH` to the installed module or `CHROMIUM_PATH` to a specific Chromium binary if necessary. Optionally set `SCREENSHOT_DIR` to save test screenshots. No Playwright dependencies are required for site visitors.

## Known limitations and decisions

- Placeholder artwork is entirely synthetic and illustrative (12 original procedural landscape studies), not photography by the owner. Typography, palette, bench, room details and placement are proposal defaults.
- Three.js is pinned to 0.160.1 and locally vendored; no runtime CDN. Warm lighting is simulated using procedural baked textures and simple geometry, not physical realtime illumination. Printed images are unlit with sRGB color space and no tone mapping.
- The first artwork crops only in the decorative entrance hero, not in the exhibit frames or inspection views.
- Direct export/preview is local; the source ZIP can be committed to the owner's existing repository. No Git push, public hosting, Google Sites edit, DNS modification, or real artwork upload was performed.
- No audio, guided tour, additional rooms, or custom subdomain included.
- Real device compatibility, full keyboard/assistive-technology accessibility audit, hardware FPS, published GitHub Pages path and actual Google Sites iframe behavior remain release checks.
