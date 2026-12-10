# Release verification

Tested December 9, 2026 (America/Los_Angeles).

## Automated checks

- TypeScript production build: passed.
- Vitest: 34 tests covering literal/quoted/tag/color/Chinese search, CJK OCR spacing, evidence integrity, source detection, palette and similarity math, report content, soft-delete/recovery, removing collection memberships without deleting originals, source URL validation, backup type/version/size checks, missing-file atomicity, and repeat-restore deduplication.
- Dependency audit: no reported vulnerabilities after patching node-tooling dependencies.

Run `npm ci`, `npm test`, and `npm run build` to reproduce. GitHub Actions runs these checks on pushes and pull requests.

## Actual browser flows

The production bundle was served locally and tested using the browser UI, with isolated browser storage origins for restore tests.

| Flow                  | Observed result                                                                                                                    |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| First visit           | Ten labeled sample images, three collections, generated discoveries; personal library remains empty                                |
| Sample search         | Searching `natural` finds seven matching images across title/tag/note/OCR content                                                  |
| Import                | Three actual files (two SVG scan samples and a JPEG photograph) added with original bytes retained                                 |
| English OCR           | Field notebook recognized with 91% reported engine confidence; extracted text is editable                                          |
| English + Chinese OCR | Bilingual scan recognized with 93% engine confidence, including Chinese text, English text, and `128.50`                           |
| Noisy photo OCR       | Forest photo's 26% confidence output was discarded on re-scan, removing a false keyword connection                                 |
| Edit and refresh      | Changed image title, tags, and note remained after reload                                                                          |
| Collection            | Selected imported image added to a newly created collection, membership persisted                                                  |
| Note                  | Research note saved with its source image reference                                                                                |
| Visual search         | Local CLIP model loaded and indexed imported images; `a forest with tall trees` ranked the forest photograph first                 |
| Backup                | ZIP downloaded with three originals and a collection; each original's SHA-256 matched the import record                            |
| Restore               | ZIP restored into a separate-origin empty personal library; title, note, tags, OCR text, and collection membership remained intact |
| Trash and recovery    | Moved an imported image to Trash and restored it through the UI                                                                    |
| Report                | Markdown research report downloaded with evidence and image index                                                                  |
| Language              | Switching to Chinese translated navigation, filters, dialogs, and descriptions                                                     |
| Responsive layout     | 390 × 844 viewport inspected, including Chinese library and expanded filters; no horizontal document overflow                      |
| Browser errors        | No JavaScript errors during production visual-search verification                                                                  |

## Public HTTPS verification

The public deployment was opened without an application sign-in. The home page, image assets, OCR worker, and credits page returned successful anonymous responses. Through the public site UI:

- Imported a bilingual test scan twice plus a photograph: exactly two images were saved and one duplicate skipped.
- Recognized Chinese and English text on the hosted OCR worker; `自然材料` found the scan even with OCR-inserted spaces.
- Downloaded the optional CLIP model and indexed both images; `tall trees in a forest` ranked the forest image first.
- Kept the sample/personal libraries separated and returned the delivered browser tab to the sample gallery.
- Linux CI passed install, 34 tests, TypeScript/Vite build, and dependency audit after skipping unused server-side CUDA binaries. [Verified CI run](https://github.com/Jameslovecs/stillroom/actions/runs/48458388679).

## Limits of verification

- Tested in the embedded Chromium browser on macOS. Safari, Firefox, iOS, Android, and all HEIC variants were not independently tested.
- No stress claim for thousands of large originals; ZIP assembly is memory-bound. Practical limits are documented in the README and UI.
- OCR confidence is the engine's metric, not an independently calibrated accuracy score.
- The visual model was validated on a small mixed image set, not a benchmark dataset.
- Permanent deletion confirmation is covered by code review; no user-owned files were deleted during verification.

## Photos-style interface update

The redesigned interface was checked at desktop size and at 390 × 844 in Chromium, in English and Simplified Chinese. Search returned the same seven `natural` matches; compact and comfortable grids, the image-title toggle, selection checkmarks and actions, the image detail window, discovery rows, and the import dialog were exercised. Chinese filters and the mobile sidebar remained usable, with document width equal to viewport width. No browser JavaScript errors were observed. Existing personal images and sample data remained intact; the database schema is unchanged.
