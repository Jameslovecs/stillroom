# Stillroom

**A private library for your images and research.**

A working, local-first visual library for photos, screenshots, and scanned notes. English by default, with Simplified Chinese throughout the interface. No account, server, API key, subscription, or paid inference service is required.

**Live:** https://stillroom-library.jamesbonds520.chatgpt.site

## What you can do

- Import images in batches, drag and drop, paste screenshots, or select a folder.
- Keep the original files, with generated thumbnails and previews for browsing.
- Read English and Simplified Chinese text with in-browser Tesseract OCR. Correct the transcription when needed.
- Analyze a batch of photos with a free local Florence-2 model. Each photo gets an editable scene description and bilingual subject labels; completed results are saved immediately, and batches can be paused and continued.
- Search scene descriptions and subjects in English or Chinese, alongside titles, filenames, OCR text, tags, notes, sources, and color families. Combine `tag:design color:green` or search a `"quoted phrase"`.
- Enable an optional, free local CLIP model for visual search using an English description. The model downloads on demand; images are never sent to a model provider.
- Organize collections, favorite images, edit metadata, use multi-select, and add shared tags.
- Discover recurring scenes, subjects that differ within a scene group, capture dates from original EXIF, and darker images to review. Compare 2–6 images side by side. Every finding links its supporting images and explains the method. Shared words, colors, sources, and similar layouts remain available.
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

The build automatically copies OCR files into `public/ocr/` and the standard single-threaded ONNX WebAssembly runtime into `public/onnx/`. Both directories are generated and ignored by Git. No runtime environment variables are needed. The project npm configuration skips unused Node/CUDA binaries because image processing runs in the browser. On package managers that ignore this setting, set `ONNXRUNTIME_NODE_INSTALL_CUDA=skip` during dependency installation.

## Deploy for free

The app is entirely static. Build with `npm ci && npm run build`, then host **all of `dist/`** at an HTTPS root origin. The included Sites manifest publishes to the live URL above. Deployment instructions for Sites and alternative free hosting are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

There is no backend to run and no inference bill. Do not enable paid hosting or external model APIs without the owner's approval. Hosting provider limits can change; monitor them before scaling beyond a personal/public demo deployment.

## Data ownership and privacy

All personal data lives in IndexedDB **in the current browser profile and origin**. Sample assets are fetched from the same website. OCR downloads language packs from jsDelivr; photo analysis downloads Florence-2 files and optional visual search downloads CLIP files from Hugging Face. Both model runtimes are served by the same website. These requests transmit ordinary network metadata, but **not your images or their text**. The interface uses system fonts, and OCR code is served locally. Only EXIF capture time and camera make/model are read for grouping; GPS is not analyzed. Original image bytes may still contain location metadata when exported. No analytics or tracking scripts are present.

A public website is not a public image library. Visitors cannot see one another's files.

Browser storage is not cloud backup. Clearing site data, changing devices/origins, or using private browsing can lose access to your library. Use **Settings → Download full backup**, and restore the ZIP on the destination browser. You may request persistent storage, but the browser decides whether to grant it.

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the data model, algorithms, security boundaries, and backup format.

## Apple Photos

On Mac, select images in Photos, choose **File → Export → Export Photos**, and import those exports. On iPhone, the upload control can open the photo picker. Stillroom does **not** connect to iCloud, automatically scan the system photo library, or sync across devices. HEIC decoding is attempted locally; export JPEG when a particular file/encoding is unsupported.

## Practical limits

- Maximum 30 MB per imported image, 250 files per batch. Imports preserve original bytes.
- Backup restore is limited to 250 MB compressed / 500 MB declared expanded data and 2,000 image records. Malformed archives are rejected; restoration writes atomically after preparation. Duplicate originals are skipped; missing analysis can be restored without overwriting existing descriptions.
- ZIP backup/export is assembled in memory. Very large libraries should be exported by collection or in smaller batches; keep original files outside the browser too.
- Text recognition can miss handwriting, small text, rotated scans, and complex layouts. Low-confidence output is discarded, and transcriptions remain editable.
- Photo analysis first downloads about **285 MB** of model/runtime files. A recent desktop browser is recommended; phones may be slower or run out of memory. Keep the page open. Completed results survive a reload; choose Analyze photos again to process the remaining images.
- The local model generates **English descriptions**. Subject labels, search, and derived insights support English and Simplified Chinese; descriptions can be manually corrected in either language. This release does not automatically translate arbitrary descriptions.
- Model descriptions can omit or misidentify details. Derived findings count and compare saved descriptions, EXIF dates, or measured pixels; every finding has image evidence. A shared scene does not establish the same location or identity, and an unmentioned object may still be present. No personal profiling is performed.
- Optional visual search downloads roughly 170 MB on first use and requires sufficient memory. It is best on a recent desktop browser. Re-enable it after a page reload; cached files and saved embeddings are reused. English queries work best.
- GIFs use a still-image preview; original animation remains in the original download. Multi-page scans, PDF import, video, live iCloud sync, extensions, multi-user sharing, and cloud accounts are not implemented.
- The app shell requires an internet connection to first load. This release does not claim full offline/PWA caching support.

## Verification

`npm test` runs behavior tests covering search, Chinese subjects, scene grouping/comparison, EXIF dates, analysis queue pause/retry/recovery, evidence integrity, reports, database deletion/restore, safe source URLs, and backup validation. The release was also exercised through the actual browser UI with real imported files. The release test record is in [docs/TESTING.md](docs/TESTING.md).

## Design & credits

The interface takes cues from [iCloud Photos](https://support.apple.com/en-au/guide/icloud/mm73262d11fe/icloud): a neutral sidebar, system typography, blue controls, compact toolbars, and a regular photo grid. Image titles can be shown on demand; two grid sizes are available. Eagle and Are.na informed asset organization and research connections. This is original code and design, with no affiliation to Apple or these products.

Original sample illustrations are generated from source in `scripts/create-samples.mjs`. Sample receipt/newsletter/reading content is fictional. Photography is from Unsplash; credits and source asset URLs are in [public/credits.html](public/credits.html). Photo understanding uses the MIT-licensed [Florence-2-base-ft ONNX model](https://huggingface.co/onnx-community/Florence-2-base-ft), pinned to revision `e88a44eaf3791a35eae0c5a47b3dbcd36e67eb6f`. EXIF parsing uses exifr (MIT). Open-source library and model licenses remain with their authors.

Code is MIT licensed. See [LICENSE](LICENSE).
