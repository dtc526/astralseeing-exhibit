import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { wallCounts, photoNames, createManifest, buildExhibit } from '../scripts/build-exhibit.mjs';
import { wallCenters } from '../js/layout.mjs';

test('all 1–12 photo counts use balanced walls, valid slots, and stable order', () => {
  for (let n = 1; n <= 12; n++) {
    const counts = wallCounts(n);
    assert.equal(counts.reduce((a, b) => a + b), n);
    assert.equal(counts[0], counts[2]);
    assert.ok(counts.every(count => count <= 4));
    if (n >= 3) assert.ok(Math.max(...counts) - Math.min(...counts) <= 1);
    const files = Array.from({ length: n }, (_, i) => `frame-${i + 1}.webp`).reverse();
    const manifest = createManifest({ title: 'Test', room: { speed: 2 } }, files);
    assert.equal(manifest.artworks.length, n);
    assert.equal(manifest.room.speed, 2);
    assert.equal(manifest.artworks[0].image, 'assets/photographs/frame-1.webp');
    assert.equal(new Set(manifest.artworks.map(a => `${a.wall}:${a.position}`)).size, n);
    // Test the actual renderer's centering helper for every wall and count.
    ['left', 'back', 'right'].forEach((wall, i) => {
      const centers = [...wallCenters(manifest.artworks, wall).values()];
      assert.equal(centers.length, counts[i]);
      centers.forEach((center, j) => {
        assert.ok(Math.abs(center + centers[centers.length - j - 1] - 1) < 1e-10);
        if (j) assert.ok(Math.abs(center - centers[j - 1] - 1 / centers.length) < 1e-10);
      });
    });
  }
  assert.deepEqual(wallCounts(1), [0, 1, 0]);
  assert.deepEqual(wallCounts(2), [0, 2, 0]);
  assert.deepEqual(wallCounts(12), [4, 4, 4]);
});

test('arbitrary filenames and supported extensions, spaces and URL characters', () => {
  const file = name => ({ name, isFile: () => true });
  const names = photoNames([
    ...['Photo 10.JPG', 'Photo 2.jpg', 'sunset#1.PNG', 'a.jpeg', 'a.avif', 'b.WeBp',
      'unavailable.webp', '.hidden.jpg', 'readme.md', 'sample.heic'].map(file),
    { name: 'directory.png', isFile: () => false }
  ]);
  assert.deepEqual(names, ['a.avif', 'a.jpeg', 'b.WeBp', 'Photo 2.jpg', 'Photo 10.JPG', 'sunset#1.PNG']);
  const manifest = createManifest({}, names);
  assert.equal(manifest.artworks[3].image, 'assets/photographs/Photo%202.jpg');
  assert.equal(manifest.artworks[5].image, 'assets/photographs/sunset%231.PNG');
  assert.equal(createManifest({}, ['01.webp']).artworks[0].title, 'Photo 01');
});

test('actual folder scan caps at 12, regenerates on removal and preserves gallery settings', async () => {
  const root = await mkdtemp(join(tmpdir(), 'astral-test-'));
  try {
    const photos = join(root, 'assets', 'photographs');
    await mkdir(photos, { recursive: true });
    await mkdir(join(root, 'data'));
    const manifestPath = join(root, 'data', 'exhibition.json');
    const config = { title: 'The AstralSeeing Gallery', room: { speed: 2 }, artworks: [{ id: 'stale' }] };
    await writeFile(manifestPath, JSON.stringify(config));
    await Promise.all(Array.from({ length: 13 }, (_, n) => writeFile(join(photos, `night-${n + 1}.JPG`), 'test')));
    await writeFile(join(photos, 'unavailable.webp'), 'fallback');
    const logs = [];
    const full = await buildExhibit(root, msg => logs.push(msg));
    assert.equal(full.artworks.length, 12);
    assert.match(logs[0], /night-13\.JPG/);
    assert.equal(full.artworks.at(-1).image, 'assets/photographs/night-12.JPG');
    await Promise.all(Array.from({ length: 12 }, (_, n) => rm(join(photos, `night-${n + 2}.JPG`))));
    const small = await buildExhibit(root, () => {});
    assert.equal(small.artworks.length, 1);
    assert.equal(small.artworks[0].wall, 'back');
    assert.equal(small.title, config.title);
    assert.equal(small.room.speed, 2);
    await rm(join(photos, 'night-1.JPG'));
    await assert.rejects(buildExhibit(root, () => {}), /No supported photos/);
    assert.deepEqual(JSON.parse(await readFile(manifestPath, 'utf8')), small);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
