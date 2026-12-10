# Architecture

## Runtime

React 19 + TypeScript + Vite; no server-side application. Dexie wraps IndexedDB transactions. The app is deployed as static files, including local OCR workers/wasm and the standard ONNX WASM runtime. Typography uses system fonts.

- `src/App.tsx`: navigation, collections, notes, import queue, settings, and language toggle.
- `src/components/Detail.tsx`: original image details, notes/tags/source, editable transcription, palette, references.
- `src/lib/images.ts`: decode, HEIC fallback, rescaling, SHA-256, dominant palette, difference hash.
- `src/lib/ocr.ts`: sequential worker-based OCR queue, retry, pause after current image.
- `src/lib/photo.worker.ts`: pinned Florence-2-base-ft q8 model, detailed image captions, and sampled pixel brightness.
- `src/lib/photo-analysis.ts`: sequential caption queue, progress, immediate persistence, pause/retry, and worker cleanup.
- `src/lib/photo-insights.ts`: bilingual visible-subject taxonomy, evidence groups, bounded comparison candidates, EXIF date groups, and backup field validation.
- `src/lib/photo-metadata.ts`: exifr parsing restricted to capture time and camera make/model.
- `src/lib/vision.worker.ts`: on-device CLIP vision/text encoders; runs in a worker, WASM single-threaded for broad compatibility without cross-origin isolation.
- `src/lib/analysis.ts`: substring search and deterministic evidence-backed findings; related image ranking uses shared terms, color, difference hash, and CLIP embeddings when present.
- `src/lib/backup.ts`: ZIP generation, validation, deduplication, atomic restore.
- `src/lib/db.ts`: persistence and non-destructive library operations.

## Persistence

`stillroom-library` IndexedDB contains `assets`, `collections`, and `notes`. Assets store original, thumbnail, and preview Blobs; original filenames and dates; editable text and metadata; SHA-256 and difference hash; color family/palette; optional normalized CLIP embeddings; photo descriptions, review status, subjects, original model output after corrections, capture metadata and brightness measurements; and a soft-delete timestamp. These optional fields do not require a schema/index migration. Collections use many-to-many asset membership. Notes reference asset IDs. Settings are kept separately in localStorage.

Demo records carry `demo: true` and stable prefixed IDs. Queries, personal backups, and restored content keep them separate from personal records. The sample seed does not upload anything and is initialized only when absent.

## Analysis methods

**Text search:** case-insensitive, AND across whitespace tokens, quoted phrases, `tag:` and `color:` filters. Chinese substring matching is supported. Photo descriptions and bilingual subject labels participate in literal search. This is literal search unless the user explicitly selects Visual.

**Topics:** distinct words occurring in at least two images' titles, tags, notes, or OCR output. Repeated words within a single image count once. Observations with identical evidence sets are deduplicated.

**Color:** 64×64 pixel sample quantized into RGB buckets, with five dominant palette values and one hue-family label. A color observation requires at least three images.

**Near duplicates:** 64-bit difference hashes, a maximum Hamming distance of six, and aspect ratios within 0.12. This finds candidates rather than deleting anything. Flat/simple layouts may produce false positives.

**Exact duplicates:** SHA-256 of original bytes. A match against personal library or trash is skipped. The image is never overwritten.

**Repeated sources:** domains found in OCR text or user-entered source URLs, with at least two distinct supporting images.

**Visual search:** MIT-licensed `Xenova/clip-vit-base-patch32` ONNX q8 image and text models via Transformers.js. Embeddings are normalized. Results are ranked by cosine similarity, not a calibrated confidence score. This search encoder is separate from photo captioning. Both workers use the website-hosted standard ONNX WASM runtime, one thread, without cross-origin isolation.

**Photo descriptions:** MIT-licensed `onnx-community/Florence-2-base-ft`, pinned revision `e88a44eaf3791a35eae0c5a47b3dbcd36e67eb6f`. All components use q8 and WASM. The task is `<DETAILED_CAPTION>`, with 80 new tokens maximum, one beam, deterministic sampling, and repetition control. A shorter detailed caption was preferred over the more verbose task after the latter introduced extra unsupported details in verification. This is a small generative model, not a guarantee of scene accuracy.

**Batch processing:** only one photo is inferred at a time, using the saved preview rather than a full-size original. Starting photo analysis releases OCR and CLIP workers to bound memory. Each successful result is committed immediately. Pause terminates the model worker; continuing skips completed photos. Failed images remain retryable, and three consecutive failures stop the batch. Reloading requires choosing Analyze again, which also skips completed items. Reviewed corrections survive a forced rerun. Errors and deletions do not resurrect images. New imports can be analyzed automatically after the user enables it.

**Photo findings:** scene labels are extracted from saved descriptions using English and Chinese visible-subject vocabulary, excluding simple negations. Recurring themes count distinct images; equivalent evidence sets are deduplicated. Comparisons use shared subjects and difference-hash similarity, then display both descriptions and supporting images. Candidate generation is bounded through subject buckets rather than an all-pairs library scan. Differences mean “mentioned in one description,” not proven object absence. Users can select any 2–6 images for a manual side-by-side comparison. Editing a description immediately updates subjects, search, reports, and derived findings.

**Capture dates and review cues:** EXIF `DateTimeOriginal` is validated as a calendar date and kept as camera-local wall time, with no invented timezone. Upload dates are never presented as capture dates. Make and model are optional; GPS is not read. A darker-image review group requires more than 65% dark sampled pixels, measured directly from a 128px image; it is not a quality score.

## Backup format

A version 1 ZIP contains `stillroom.json` with a format/version marker, export timestamp, asset metadata, collections, and research notes. Original image bytes live at `images/<id>`. Thumbnails and hashes are rebuilt on restore. No system filesystem paths are extracted. Strings and lists are bounded; archive counts and declared uncompressed sizes are checked before expanding entries. All new records are committed in a single transaction only after preparation succeeds. Existing original hashes are deduplicated. Photo descriptions/review state, capture metadata, and brightness measurements are validated and restored. A duplicate can receive missing analysis without replacing a current description or correction. There is no automatic replacement or deletion of current data.

ZIP exports of a view have original filenames with safe numeric prefixes plus `metadata.json`. These are portable asset exports, not full restorable library backups; the UI distinguishes them.

## Security and resource boundaries

- No credentials, backend secrets, API keys, accounts, or personal image uploads.
- React renders user/OCR strings as text, never `dangerouslySetInnerHTML`.
- Source links are clickable only when they parse as HTTP(S); external links use `noreferrer`.
- SVG imports are decoded through an image element then rasterized for display. Raw files are only retained for explicit original download; they are never injected into the page DOM.
- File size, pixel count, per-batch count, ZIP size, expanded size, and record count are bounded.
- Original files may retain EXIF and other metadata; explicit exports preserve original bytes. Users should consider that before sharing an export.
- On-device language/model loading can fail due to memory, unavailable network, or browser support; errors remain retryable, and ordinary library/text search continues working.
- Dependency overrides update `sharp` and `tar` used by node-side package tooling, while keeping the known CLIP browser runtime compatible with the static hosting asset-size limit.
