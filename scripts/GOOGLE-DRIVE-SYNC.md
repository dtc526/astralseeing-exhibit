# AstralSeeing — Google Drive sync setup

The Drive folder becomes the **one-way source of truth** for the publicly displayed collection. The script mirrors the selected photos to `dtc526/astralseeing-exhibit` on `main`, inside `assets/photographs/`. Cloudflare Pages then detects the single GitHub commit and regenerates the live exhibit. It does not need a GitHub Actions runner or your computer to remain on.

## 1. Create and populate a dedicated Drive folder

Use a private folder such as **AstralSeeing Exhibit Photos**. Add web-ready copies of the photos intended for **public** display before the first sync. The script does not alter or strip EXIF/location metadata, so remove sensitive metadata yourself and keep your original masters elsewhere.

Copy its folder ID, the text after `/folders/` in the Google Drive folder URL.

- JPG, JPEG, PNG, WebP and AVIF, with arbitrary filenames (case-insensitive extensions).
- The first 12 photos in natural filename order are selected; extras are logged and not mirrored. If you wish to curate their order, use numbered filename prefixes.
- Files must be non-empty and max **10 MiB each** (a conservative limit for the Apps Script runtime). Exporting approximately 2048 px at reasonable quality is recommended.
- The script ignores subfolders, hidden files, unsupported types and the reserved `unavailable.webp`.
- Keep unique filenames; Drive allows duplicate names, but the sync rejects them rather than silently overwriting anything.
- Removing a photo from Drive removes it from the current GitHub branch/gallery on the next sync. **This does not erase Git history or old Cloudflare deployments.** Empty folders are skipped, never published.

## 2. Generate a restricted GitHub token

Open [GitHub fine-grained personal access tokens](https://github.com/settings/personal-access-tokens/new).

- Token name: AstralSeeing Drive Sync
- Resource owner: dtc526
- Repository access: **Only select repositories** → **astralseeing-exhibit**
- Repository permissions: **Contents → Read and write**. Leave other optional permissions disabled.
- Choose an expiration date and note that you will need to renew the token when it expires.

Copy the token securely. Never paste it in chat, GitHub files, public notes, or source code. Do not give the Apps Script project edit access to other people: editors can access its Script properties.

## 3. Create a private Google Apps Script project

1. Open [script.google.com](https://script.google.com/) and create a new standalone project named **AstralSeeing Drive Sync**.
2. Open the GitHub version of [google-drive-sync.gs](google-drive-sync.gs), select Raw or Copy raw file, and paste its entire contents into the Apps Script editor's `Code.gs`. Save.
3. Under **Project Settings**, enable showing the `appsscript.json` manifest. In the editor, open that manifest and replace its contents with [google-drive-sync-manifest.json](google-drive-sync-manifest.json). This declares only read-only Drive, external requests (GitHub), and trigger-management scopes. Save.
4. In **Project Settings → Script properties**, add these properties:

   | Property | Value |
   | --- | --- |
   | `DRIVE_FOLDER_ID` | The dedicated Drive folder ID (not the entire URL) |
   | `GITHUB_TOKEN` | Your fine-grained GitHub token |

   These values belong **only** in your private Apps Script project's settings. The repository source files have no secrets.

## 4. Preview, synchronize, and enable

In the function dropdown in the Apps Script editor:

1. Select **previewSync**, click Run, and approve the requested permissions for your own private script (Drive read-only, external requests, and trigger management). Check the execution log for the list of selected photographs and every addition, replacement and removal. This function makes no changes to GitHub.
2. If the preview is correct, select **syncNow** and Run. Check the execution log for one new GitHub commit, or a message saying the repository is already synchronized.
3. Check [the live Cloudflare exhibit](https://astralseeing-exhibit.pages.dev/) after deployment.
4. Select **installSyncTrigger** and Run. This creates one recurring trigger that checks every 15 minutes. Automatic changes must appear in two consecutive scans before being published to prevent accidentally displaying a partially uploaded replacement collection. Expect roughly 15–30 minutes for a completed change, plus deployment time. Run `syncNow` to apply a completed collection immediately.

**No need to deploy the Apps Script as a web app.** Its time-driven trigger runs it privately under your account.

If the folder is unchanged there is no GitHub commit. Only regular photo files under the target directory can be added/replaced/deleted. The fallback, other files, gallery code, and Google Sites are never modified. GitHub concurrent changes are protected by a non-forced branch update. The script compares Git blob SHA-1 hashes, stages all changes, and publishes them together in one commit.

Run **removeSyncTrigger** to disable automation. If you renew your GitHub token, update the `GITHUB_TOKEN` property and run a preview again. Script executions and errors are visible in the Apps Script **Executions** section.

## Test status

The source has been syntax-checked and exercised in Node.js with mocked Apps Script and GitHub services (preview, atomic mirror, unchanged content, trigger management, natural sorting, replacement, duplicate and malformed files, empty-folder guard, and concurrent Drive modification). It has not been authorized or run against the user's live Google Drive or GitHub using an access token yet. The first live run must be a preview.

Local tests: `node --test tests/drive-sync.test.cjs`.
