// AstralSeeing — Google Drive to GitHub photo synchronization.
// Copy this file into a PRIVATE standalone Google Apps Script project.
// Set DRIVE_FOLDER_ID and GITHUB_TOKEN in Project Settings > Script properties.
// Run previewSync, then syncNow, then installSyncTrigger.
// The GitHub token must have Contents: read and write for this repository only.

const SYNC = Object.freeze({
  repo: 'dtc526/astralseeing-exhibit',
  branch: 'main',
  path: 'assets/photographs/',
  maxPhotos: 12,
  maxBytes: 10 * 1024 * 1024, // Conservative limit for Apps Script memory/runtime.
  intervalMinutes: 15,
  last: 'EXHIBIT_LAST_SYNC',
  pending: 'EXHIBIT_PENDING_SYNC',
  cache: 'EXHIBIT_HASH_CACHE',
});
const SORT = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const compareNames_ = (a, b) => SORT.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);

function previewSync() { return runSync_('preview'); }
function syncNow() { return runSync_('manual'); }
function scheduledSync() { return runSync_('scheduled'); }

function installSyncTrigger() {
  settings_(); // Don't install until credentials and folder ID exist.
  if (!PropertiesService.getScriptProperties().getProperty(SYNC.last)) {
    throw new Error('Run previewSync and then syncNow successfully before installing the trigger.');
  }
  if (ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'scheduledSync')) {
    console.log('The sync trigger already exists.');
    return;
  }
  ScriptApp.newTrigger('scheduledSync').timeBased().everyMinutes(SYNC.intervalMinutes).create();
  console.log('Installed: checks every 15 minutes.');
}

function removeSyncTrigger() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'scheduledSync')
    .forEach(t => ScriptApp.deleteTrigger(t));
  console.log('Automatic exhibit sync disabled.');
}

function settings_() {
  const props = PropertiesService.getScriptProperties();
  const folderId = (props.getProperty('DRIVE_FOLDER_ID') || '').trim();
  const token = (props.getProperty('GITHUB_TOKEN') || '').trim();
  if (!folderId || !token) throw new Error('Set DRIVE_FOLDER_ID and GITHUB_TOKEN in Script properties.');
  return { props, folderId, token };
}
function photoName_(name) {
  return typeof name === 'string' && !name.startsWith('.') &&
    name.toLowerCase() !== 'unavailable.webp' && /\.(jpe?g|png|webp|avif)$/i.test(name);
}
function validName_(name) {
  return !/[\/\\\u0000-\u001f\u007f]/.test(name) && name !== '.' && name !== '..' &&
    Utilities.newBlob(name).getBytes().length <= 255;
}
function hex_(bytes) {
  return bytes.map(b => (b & 255).toString(16).padStart(2, '0')).join('');
}
function sha256_(text) {
  return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8));
}
function blobSha_(bytes) {
  // Git hashes the uncompressed object header followed by the exact file bytes.
  const header = Utilities.newBlob('blob ' + bytes.length + '\0').getBytes();
  return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_1, header.concat(bytes)));
}
function snapshot_(folderId) {
  const iter = DriveApp.getFolderById(folderId).getFiles();
  const photos = [], seen = new Set();
  while (iter.hasNext()) {
    const f = iter.next();
    if (f.isTrashed()) continue;
    const name = f.getName();
    if (!photoName_(name)) continue;
    if (!validName_(name)) throw new Error('Unsupported filename: ' + name);
    const key = name.normalize('NFC').toLowerCase();
    if (seen.has(key)) throw new Error('Duplicate photo filename in Drive; rename one: ' + name);
    seen.add(key);
    const size = f.getSize();
    photos.push({ name, file: f, id: f.getId(), size, modified: f.getLastUpdated().getTime() });
  }
  photos.sort((a, b) => compareNames_(a.name, b.name));
  const selected = photos.slice(0, SYNC.maxPhotos);
  for (const photo of selected) {
    if (photo.size <= 0 || photo.size > SYNC.maxBytes) {
      throw new Error('Photo must be non-empty and no larger than 10 MiB: ' + photo.name);
    }
  }
  return {
    selected,
    ignored: photos.slice(SYNC.maxPhotos).map(p => p.name),
    fingerprint: sha256_(JSON.stringify(selected.map(p => [p.name, p.id, p.size, p.modified]))),
  };
}

function api_(cfg, method, endpoint, body) {
  const options = {
    method, muteHttpExceptions: true, followRedirects: false,
    headers: {
      Authorization: 'Bearer ' + cfg.token,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  };
  if (body !== undefined) {
    options.contentType = 'application/json';
    options.payload = JSON.stringify(body);
  }
  const response = UrlFetchApp.fetch('https://api.github.com/repos/' + SYNC.repo + endpoint, options);
  const status = response.getResponseCode();
  let data;
  try { data = JSON.parse(response.getContentText()); } catch (_) { data = {}; }
  if (status < 200 || status >= 300) {
    // Do not log request headers, credentials, or arbitrary responses.
    throw new Error('GitHub API ' + method.toUpperCase() + ' ' + endpoint + ' returned HTTP ' + status + '.');
  }
  return data;
}
function head_(cfg) {
  const data = api_(cfg, 'get', '/git/ref/heads/' + SYNC.branch);
  if (!data.object || !/^[0-9a-f]{40}$/.test(data.object.sha)) throw new Error('Cannot identify GitHub branch head.');
  return data.object.sha;
}
function remote_(cfg) {
  const parent = head_(cfg);
  const commit = api_(cfg, 'get', '/git/commits/' + parent);
  const tree = commit.tree.sha;
  const result = api_(cfg, 'get', '/git/trees/' + tree + '?recursive=1');
  if (result.truncated || !Array.isArray(result.tree)) throw new Error('Incomplete GitHub tree; refusing to sync.');
  const existing = new Map(), allPaths = new Map();
  for (const entry of result.tree) {
    if (!entry.path.startsWith(SYNC.path)) continue;
    const name = entry.path.slice(SYNC.path.length);
    if (name.includes('/')) continue;
    allPaths.set(name, entry);
    if (entry.type === 'blob' && /^100(644|755)$/.test(entry.mode) && photoName_(name)) {
      existing.set(name, entry);
    }
  }
  return { parent, tree, existing, allPaths };
}
function readBytes_(photo) {
  const bytes = photo.file.getBlob().getBytes();
  if (bytes.length !== photo.size || !bytes.length || bytes.length > SYNC.maxBytes) {
    throw new Error('Photo changed while being read, or invalid file size: ' + photo.name);
  }
  // Reject obvious wrong formats; no image transformation or metadata stripping.
  const u = i => bytes[i] & 255;
  const ascii = (i, n) => String.fromCharCode(...bytes.slice(i, i + n).map(b => b & 255));
  const ext = photo.name.split('.').pop().toLowerCase();
  const ok = ext === 'jpg' || ext === 'jpeg'
    ? bytes.length > 3 && u(0) === 255 && u(1) === 216 && u(2) === 255
    : ext === 'png'
      ? bytes.length > 8 && [137,80,78,71,13,10,26,10].every((v,i) => u(i) === v)
      : ext === 'webp'
        ? bytes.length > 12 && ascii(0,4) === 'RIFF' && ascii(8,4) === 'WEBP'
        : bytes.length > 16 && ascii(4,4) === 'ftyp' && /avif|avis/.test(ascii(8,Math.min(64,bytes.length-8)));
  if (!ok) throw new Error('Photo does not appear to match its file extension: ' + photo.name);
  return bytes;
}
function cache_(props) {
  try { return JSON.parse(props.getProperty(SYNC.cache) || '{}') || {}; }
  catch (_) { return {}; }
}
function plan_(snapshot, remote, cfg) {
  const previous = cache_(cfg.props);
  const next = Object.create(null);
  const selected = new Set(snapshot.selected.map(p => p.name));
  const uploads = [], deletions = [];
  for (const p of snapshot.selected) {
    if (remote.allPaths.has(p.name) && !remote.existing.has(p.name)) {
      throw new Error('Refusing to overwrite a non-photo GitHub path: ' + p.name);
    }
    const old = previous[p.id];
    p.sha = old && old.size === p.size && old.modified === p.modified &&
      /^[0-9a-f]{40}$/.test(old.sha) ? old.sha : blobSha_(readBytes_(p));
    next[p.id] = { size: p.size, modified: p.modified, sha: p.sha };
    const existing = remote.existing.get(p.name);
    if (!existing || existing.sha !== p.sha) {
      uploads.push({ photo: p, action: existing ? 'replace' : 'add' });
    }
  }
  for (const [name, entry] of remote.existing) {
    if (!selected.has(name)) deletions.push({ name, mode: entry.mode });
  }
  return { uploads, deletions, next };
}

function runSync_(mode) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) { console.log('Another sync is running; skipped.'); return; }
  try {
    const cfg = settings_();
    const before = snapshot_(cfg.folderId);
    if (before.ignored.length) console.log('Over 12 photos; ignored: ' + before.ignored.join(', '));
    if (!before.selected.length) {
      if (mode !== 'preview') cfg.props.deleteProperty(SYNC.pending);
      console.log('No supported photos in Drive. No GitHub changes made.');
      return;
    }
    // A scheduled update must be seen twice, 15 minutes apart. This avoids
    // accidentally publishing part of a collection while a batch is uploaded.
    const last = cfg.props.getProperty(SYNC.last);
    if (mode === 'scheduled' && before.fingerprint !== last &&
        cfg.props.getProperty(SYNC.pending) !== before.fingerprint) {
      cfg.props.setProperty(SYNC.pending, before.fingerprint);
      console.log('Collection changed; waiting for the next stable scan.');
      return;
    }
    const remote = remote_(cfg);
    const plan = plan_(before, remote, cfg);
    console.log('Selected ' + before.selected.length + ' photo(s): ' + before.selected.map(p => p.name).join(', '));
    for (const change of plan.uploads) console.log(change.action.toUpperCase() + ': ' + change.photo.name);
    for (const deletion of plan.deletions) console.log('REMOVE: ' + deletion.name);
    if (mode === 'preview') { console.log('Preview only. No GitHub writes or trigger changes.'); return; }

    const unchanged = plan.uploads.length === 0 && plan.deletions.length === 0;
    if (!unchanged) {
      const entries = [];
      for (const change of plan.uploads) {
        const photo = change.photo;
        const bytes = readBytes_(photo);
        if (blobSha_(bytes) !== photo.sha) throw new Error('Photo changed during sync: ' + photo.name);
        const blob = api_(cfg, 'post', '/git/blobs', { content: Utilities.base64Encode(bytes), encoding: 'base64' });
        if (blob.sha !== photo.sha) throw new Error('GitHub blob verification failed: ' + photo.name);
        entries.push({ path: SYNC.path + photo.name, mode: '100644', type: 'blob', sha: blob.sha });
      }
      for (const deletion of plan.deletions) {
        entries.push({ path: SYNC.path + deletion.name, mode: deletion.mode, type: 'blob', sha: null });
      }

      // Don't publish if the Drive collection changed while uploads were staged.
      if (snapshot_(cfg.folderId).fingerprint !== before.fingerprint) {
        console.log('Drive changed during sync; no branch update performed.'); return;
      }
      if (head_(cfg) !== remote.parent) {
        console.log('GitHub main changed during sync; no branch update performed.'); return;
      }
      const tree = api_(cfg, 'post', '/git/trees', { base_tree: remote.tree, tree: entries });
      const commit = api_(cfg, 'post', '/git/commits', {
        message: 'Sync AstralSeeing photographs from Google Drive',
        tree: tree.sha, parents: [remote.parent],
      });
      // Never force push; a concurrent GitHub commit must not be overwritten.
      const ref = api_(cfg, 'patch', '/git/refs/heads/' + SYNC.branch, { sha: commit.sha, force: false });
      if (!ref.object || ref.object.sha !== commit.sha) throw new Error('GitHub did not confirm the new commit.');
      console.log('Published one commit: https://github.com/' + SYNC.repo + '/commit/' + commit.sha);
    } else {
      // No content changes: no commit, no unnecessary Cloudflare deployment.
      console.log('Already synchronized; no commit needed.');
    }

    cfg.props.setProperties({ [SYNC.last]: before.fingerprint, [SYNC.cache]: JSON.stringify(plan.next) });
    cfg.props.deleteProperty(SYNC.pending);
  } finally {
    lock.releaseLock();
  }
}
