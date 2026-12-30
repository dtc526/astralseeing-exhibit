# Astral Seeing — The Astral Room

**v0.1 · private prototype for review.** A lightweight walkable photography exhibition. The 12 bundled images are synthetic placeholder illustrations, not photographs by Astral Seeing. Replace these with approved work before a public exhibition launch.

## Quick start

No installation, npm, build command, backend, account, API key or CDN is required to run the gallery itself.

1. Extract the ZIP into a folder named `astral-exhibit`.
2. In Terminal (macOS/Linux) or PowerShell (Windows), change into that folder.
3. Start a static file server:

   ```sh
   python3 -m http.server 8000
   ```

   On Windows use `py -m http.server 8000` if needed.
4. Open **http://localhost:8000/** in a modern browser. Do not double-click `index.html`, because browsers restrict module and JSON loading over `file://`.
5. Stop the server with Ctrl+C.

To test the GitHub Pages-style repository subpath, run the same server in the **parent** folder instead and open **http://localhost:8000/astral-exhibit/**.

## Visiting the room

- Select **Enter the exhibition** to initialize 3D; the entry screen and 2D option work without loading Three.js.
- Desktop: WASD or arrow keys to walk; drag to look; Q/E to turn left/right using a keyboard. Click a photograph to inspect it. Escape closes the inspection. The previous/next buttons or Left/Right keys browse the works in order.
- Mobile: use the directional pad for movement, swipe the canvas to look, and tap a photograph. The small left/right buttons turn the view without swiping. Portrait and landscape are supported, though landscape has a wider view of the room.
- Use **2D gallery** for a keyboard-operable, non-3D presentation of the same work. Failed WebGL initialization or context loss automatically switches to this view.
- **Exit room** returns to the entrance. **Return** opens the existing Astral Seeing site in a new tab. There is no audio or automatic camera motion.

## Replace the artwork without modifying the engine

1. Export a **public, web-optimized copy** of each photograph, approximately 2048 px on its longest edge in WebP or JPEG format. Aim for 150–400 KB per picture (adjust based on quality). Preserve the original aspect ratio and embed or convert to sRGB. Remove EXIF GPS, private identifiers and sensitive metadata. Do not upload your original full-resolution masters to a public repository.
2. Place your exported files in `assets/photographs/`. You can replace the numbered files in place or use your own filenames.
3. Edit `data/exhibition.json` using a plain-text editor or GitHub's file editor. Update each record's image path and metadata. Paths are **relative to the site root**, not to the JSON file. Use unique IDs, separate wall slots and a genuine descriptive alt text. Keep the original quotes and commas valid.
4. Set `"placeholderMode": false` only once the public works are ready. This changes the prototype label.
5. Reload the local page and inspect the 2D and 3D views. The first artwork automatically serves as the entrance image; it is cropped decoratively there only, never in the card, frame or inspection dialog.

Example replacement record:

```json
{
  "id": "photo-01",
  "title": "Your photograph title",
  "year": null,
  "artist": "Astral Seeing",
  "image": "assets/photographs/your-image.webp",
  "alt": "Describe what is actually visible in your photograph",
  "description": "",
  "wall": "left",
  "position": 0,
  "width": 2.05
}
```

`year` can be a year number or string, or null if unknown. `artist`, `location`, `description` and `thumbnail` (a smaller local image for 2D cards) are optional. Blank fields are omitted rather than inventing details. The root artist field identifies the exhibit brand, while the record artist is the displayed attribution. Record order determines previous/next and 2D reading order.

### Room configuration

The three exhibition walls are `left`, `back` (opposite the entrance), and `right`. Each has positions 0–3. Left positions run from the entrance toward the back, back from left to right, and right from the back toward the entrance.

The default `room` values are:

```json
{
  "width": 14,
  "depth": 14,
  "height": 4,
  "eyeHeight": 1.65,
  "artCenter": 1.65,
  "speed": 1.5,
  "bench": true
}
```

Units are meters and meters/second. Art width is a requested width in meters; the renderer automatically reduces oversized portrait and landscape frames to fit the wall slot. All images keep their native proportions. Invalid or duplicate artwork slots are skipped with a warning, while missing images get an error placeholder. Configuration is bounded to sensible prototype values. Larger exhibition layouts, arbitrary wall counts, and tours are future enhancements.

## Deploy to the existing GitHub repository (after owner approval)

The target repository is [dtc526/astralseeing-exhibit](https://github.com/dtc526/astralseeing-exhibit), verified public with branch `main`. GitHub Pages has not yet been configured or verified.

1. Sign in to GitHub and open your existing repository.
2. Upload the **contents** of this source folder to the repository root. Make sure `index.html`, `style.css`, `js/`, `assets/`, `data/`, `vendor/`, `README.md` and the hidden `.nojekyll` file are at the root, not inside an extra folder. Do not overwrite unrelated owner files. Alternatively, copy the files into an existing local clone and use Git.
3. Commit the files after review.
4. On GitHub, open **Settings → Pages**, under Build and deployment choose **Deploy from a branch**, select `main` and `/ (root)`, and save.
5. Wait for the Pages deployment to complete. Open the exact HTTPS URL displayed by GitHub. For this project repository the expected address is `https://dtc526.github.io/astralseeing-exhibit/` (not a verified live URL).
6. Test both direct entry and artwork inspection on desktop and a physical mobile device before embedding.

GitHub Pages supports public repositories on GitHub Free. Private-repository Pages depends on the account's plan; even Pages from a private repository can be public. Check the host's terms and site visibility before uploading private material. The prototype contains no personal data, credentials or original photography.

### Add to Google Sites

Once the standalone GitHub Pages URL is confirmed:

1. In the Astral Seeing Google Sites editor, open **Pages**. Choose **Add → Full page embed**, give it a name such as **Virtual Exhibition**, and paste the live HTTPS Pages URL. Alternatively, use **Insert → Embed** for a section on an existing page.
2. Preview on desktop and mobile. Click inside the iframe to give it focus before testing keyboard movement, drag/touch and opening photographs. Make sure the embed is tall enough for the controls and the dialog.
3. Provide a normal, directly accessible link to the same GitHub Pages URL, e.g. **Open the virtual exhibition in a new tab**. If Google Sites' iframe limits prevent smooth use, prefer the direct link instead.
4. Publish Google Sites changes only when the owner approves the real content and integration.

No custom domain or DNS changes are necessary. A possible future subdomain requires separate approval and setup.

## Source map

| Path | Purpose |
| --- | --- |
| `index.html` | Semantic entry, 3D viewport, touch controls, 2D gallery and native modal |
| `style.css` | Branding, responsive layout, focus states and reduced-motion rules |
| `js/main.js` | Data validation, mode switching, lazy WebGL startup, resize, graphics recovery |
| `js/gallery.js` | Room geometry, baked architectural light/texture effects, framed prints and resource disposal |
| `js/controls.js` | Keyboard/touch/drag movement, camera pitch, selection distinction and collision |
| `js/interaction.js` | Shared-data inspection dialog and 2D cards |
| `data/exhibition.json` | Editable content and room configuration |
| `assets/photographs/` | 12 synthetic WebP placeholder illustrations and unavailable-image fallback |
| `vendor/three.module.js` | Pinned Three.js 0.160.1 (revision 160), vendored ES module |
| `vendor/THREE-LICENSE.txt` | Upstream Three.js MIT license |
| `tests/generate_placeholders.py` | Optional deterministic placeholder generation; Python, Pillow and NumPy needed only for regeneration; rewrites JSON artwork records |
| `tests/smoke.cjs` | Optional automated browser checks; uses Playwright and a Chromium binary installed separately |
| `TEST-REPORT.md` | Test outcomes, measured transfer, untested environments and limitations |
| `.nojekyll` | Direct static GitHub Pages hosting |

### Design and dependency notes

Three.js 0.160.1 was downloaded from jsDelivr and is vendored so the room loads with no external runtime dependencies. The original Three.js MIT license is included. Upgrade deliberately and retest. Native ES modules work under relative URLs, including repository subpaths. Artwork uses sRGB textures and an unlit material with tone mapping disabled to preserve the image appearance as much as practical. Warm architectural lighting is baked into procedural wall/floor surfaces rather than expensive realtime shadow-casting lights.

The 12 placeholder images were generated from original local procedural code for this prototype; they are synthetic atmospheric studies. They do not depict actual locations or imply authorship by the photographer. No external stock photos, music, fonts, 3D models, or analytics are included. Instrumented browser tests and the generation script are optional development tools, not runtime dependencies.

### References checked 2026-12-30

- Three.js installation and serving: https://threejs.org/manual/en/installation.html
- GitHub Pages creating a site: https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site
- GitHub Pages publishing source: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
- Google Sites embeds: https://support.google.com/sites/answer/90569

## Next steps

1. Review the placeholder room and approve or request changes to the look and feel.
2. Provide the existing GitHub repository URL and decide whether to publish a prototype or keep it local until the final photographs are ready.
3. Supply 12 web-ready photographs, actual titles, and any desired metadata.
4. Verify Firefox, Safari, physical mobile devices and real Google Sites embedding before public v1.0 release.
