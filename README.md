# Stillroom

**A private library for your images and research.**

A working, local-first visual library for photos, screenshots, and scanned notes. English by default, with Simplified Chinese throughout the interface. No account, server, API key, subscription, or paid inference service is required.

**Live:** https://stillroom-library.jamesbonds520.chatgpt.site

## What you can do

- Import images in batches, drag and drop, paste screenshots, or select a folder.
- Keep the original files, with generated thumbnails and previews for browsing.
- Read English and Simplified Chinese text with in-browser Tesseract OCR. Correct the transcription when needed.
- Search titles, filenames, OCR text, tags, notes, sources, and color families. Combine `tag:design color:green` or search a `"quoted phrase"`.
- Enable an optional, free local CLIP model for visual search using an English description. The model downloads on demand; images are never sent to a model provider.
- Organize collections, favorite images, edit metadata, use multi-select, and add shared tags.
- Discover shared words, recurring colors, repeated sources, and similar layouts. Every finding lists its actual supporting images and explains the method.
- Save research notes with references to images, or export a Markdown research report.
- Export original images and metadata, or download and restore a full ZIP backup.
- Move images to Trash, restore them, and explicitly confirm permanent deletion. Nothing is auto-deleted.
- Explore a clearly marked sample library that is separate from personal data.

## Run locally

Use Node.js **22.12+** (Node 24 LTS recommended) and npm.

```sh
git clone https://github.com/Jameslovecs/stillroom.git
cd stillroom
npm ci
node scripts/copy-ocr.mjs
npm run dev
```

Open the local URL printed by Vite. To verify the production build:

```sh
npm test
npm run build
npm run preview
```

The build automatically copies the OCR worker and WebAssembly files into `public/ocr/`. This directory is generated and ignored by Git. No runtime environment variables are needed. The project npm configuration skips unused Node/CUDA binaries because image processing runs in the browser. On package managers that ignore this setting, set `ONNXRUNTIME_NODE_INSTALL_CUDA=skip` during dependency installation.

## Deploy for free

The app is entirely static. Build with `npm ci && npm run build`, then host **all of `dist/`** at an HTTPS root origin. The included Sites manifest publishes to the live URL above. Deployment instructions for Sites and alternative free hosting are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

There is no backend to run and no inference bill. Do not enable paid hosting or external model APIs without the owner's approval. Hosting provider limits can change; monitor them before scaling beyond a personal/public demo deployment.

## Data ownership and privacy

All personal data lives in IndexedDB **in the current browser profile and origin**. Sample assets are fetched from the same website. OCR downloads language packs from jsDelivr; optional visual search downloads CLIP files from Hugging Face and its runtime from jsDelivr. These requests transmit ordinary network metadata, but **not your images or their text**. The interface uses system fonts, and OCR code is served locally. No analytics or tracking scripts are present.

A public website is not a public image library. Visitors cannot see one another's files.

Browser storage is not cloud backup. Clearing site data, changing devices/origins, or using private browsing can lose access to your library. Use **Settings → Download full backup**, and restore the ZIP on the destination browser. You may request persistent storage, but the browser decides whether to grant it.

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the data model, algorithms, security boundaries, and backup format.

## Apple Photos

On Mac, select images in Photos, choose **File → Export → Export Photos**, and import those exports. On iPhone, the upload control can open the photo picker. Stillroom does **not** connect to iCloud, automatically scan the system photo library, or sync across devices. HEIC decoding is attempted locally; export JPEG when a particular file/encoding is unsupported.

## Practical limits

- Maximum 30 MB per imported image, 250 files per batch. Imports preserve original bytes.
- Backup restore is limited to 250 MB compressed / 500 MB declared expanded data and 2,000 image records. Malformed archives are rejected; restoration writes atomically after preparation. Duplicate image content is skipped.
- ZIP backup/export is assembled in memory. Very large libraries should be exported by collection or in smaller batches; keep original files outside the browser too.
- Text recognition can miss handwriting, small text, rotated scans, and complex layouts. Low-confidence output is discarded, and transcriptions remain editable.
- Discoveries are deterministic, evidence-based observations, **not** generative summaries or personal profiling. A shared keyword or color is not a proven semantic relationship.
- Optional visual search downloads roughly 170 MB on first use and requires sufficient memory. It is best on a recent desktop browser. Re-enable it after a page reload; cached files and saved embeddings are reused. English queries work best.
- GIFs use a still-image preview; original animation remains in the original download. Multi-page scans, PDF import, video, live iCloud sync, extensions, multi-user sharing, and cloud accounts are not implemented.
- The app shell requires an internet connection to first load. This release does not claim full offline/PWA caching support.

## Verification

`npm test` runs behavior tests covering search, Chinese text, evidence integrity, palette/hash logic, reports, database deletion/restore, safe source URLs, and backup size validation. The release was also exercised through the actual browser UI with real imported files. The release test record is in [docs/TESTING.md](docs/TESTING.md).

## Design & credits

The interface takes cues from [iCloud Photos](https://support.apple.com/en-au/guide/icloud/mm73262d11fe/icloud): a neutral sidebar, system typography, blue controls, compact toolbars, and a regular photo grid. Image titles can be shown on demand; two grid sizes are available. Eagle and Are.na informed asset organization and research connections. This is original code and design, with no affiliation to Apple or these products.

Original sample illustrations are generated from source in `scripts/create-samples.mjs`. Sample receipt/newsletter/reading content is fictional. Photography is from Unsplash; credits and source asset URLs are in [public/credits.html](public/credits.html). Open-source library and model licenses remain with their authors.

Code is MIT licensed. See [LICENSE](LICENSE).
