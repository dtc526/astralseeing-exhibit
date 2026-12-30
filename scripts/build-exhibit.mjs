// Cloudflare Pages build: regenerate the display manifest from the photo folder.
// No packages, external requests, or access tokens are needed.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MAX_PHOTOS = 12;
const extensions = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif']);
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const walls = ['left', 'back', 'right'];
const compareNames = (a, b) => collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);

export function photoNames(entries) {
  return entries.filter(entry => entry.isFile() && !entry.name.startsWith('.') &&
    entry.name.toLowerCase() !== 'unavailable.webp' &&
    extensions.has(extname(entry.name).toLowerCase()))
    .map(entry => entry.name).sort(compareNames);
}

// Start with the wall facing the entrance. Once there are three photos,
// balance the walls while keeping the two side walls symmetric.
export function wallCounts(count) {
  if (!Number.isInteger(count) || count < 1 || count > MAX_PHOTOS) {
    throw new Error('An exhibition must contain between 1 and 12 photographs.');
  }
  if (count <= 2) return [0, count, 0];
  const base = Math.floor(count / 3);
  const remainder = count % 3;
  return [base + (remainder === 2 ? 1 : 0),
    base + (remainder === 1 ? 1 : 0), base + (remainder === 2 ? 1 : 0)];
}

function titleFromFilename(filename) {
  const title = basename(filename, extname(filename)).replace(/[_-]+/g, ' ').trim();
  return /^\d+$/.test(title) ? `Photo ${title}` : title || 'Untitled photograph';
}

export function createManifest(config, filenames) {
  const selected = [...filenames].sort(compareNames).slice(0, MAX_PHOTOS);
  const counts = wallCounts(selected.length);
  const artworks = [];
  counts.forEach((count, wallIndex) => {
    for (let position = 0; position < count; position++) {
      const filename = selected[artworks.length];
      const title = titleFromFilename(filename);
      artworks.push({
        id: `photo-${String(artworks.length + 1).padStart(2, '0')}`,
        title,
        image: `assets/photographs/${encodeURIComponent(filename)}`,
        alt: title,
        wall: walls[wallIndex],
        position,
        width: 2.05
      });
    }
  });
  return { ...config, placeholderMode: false, artworks };
}

export async function buildExhibit(root, info = console.log) {
  const directory = join(root, 'assets', 'photographs');
  const manifestPath = join(root, 'data', 'exhibition.json');
  const found = photoNames(await readdir(directory, { withFileTypes: true }));
  if (!found.length) {
    throw new Error('No supported photos in assets/photographs. Add at least one JPG, JPEG, PNG, WebP, or AVIF image.');
  }
  const config = JSON.parse(await readFile(manifestPath, 'utf8'));
  const manifest = createManifest(config, found);
  if (found.length > MAX_PHOTOS) {
    info(`Only the first ${MAX_PHOTOS} photographs in filename order will be shown; ignored: ${found.slice(MAX_PHOTOS).join(', ')}`);
  }
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  info(`Exhibit: ${manifest.artworks.length} photograph(s); left/back/right: ${wallCounts(manifest.artworks.length).join('/')}`);
  return manifest;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  buildExhibit(root).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
