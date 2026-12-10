# Deployment

## Existing public deployment

- Site URL: https://stillroom-library.jamesbonds520.chatgpt.site
- Source: https://github.com/Jameslovecs/stillroom
- Build output: `dist/`
- Build command: `npm run build`
- No runtime environment variables, server secrets, databases, or paid APIs.

The existing Sites deployment is tied to the project ID in `.openai/hosting.json`. Do not reuse that ID when deploying an unrelated copy.

## Sites updates

Use the Sites plugin's source-repository workflow:

1. Get the existing Site and obtain short-lived source write access.
2. Open the source checkout through the supplied Sites helper.
3. Install with `npm ci`, run `npm test`, and build with the supplied `build-site.mjs` helper (which invokes `npm run build`).
4. Synchronize source and package `.openai/hosting.json` plus `dist/` through the source helper. Keep credentials in process memory/stdin, never in source files, command arguments, or Git remotes.
5. Save the verified source commit and artifact with `save_site_version`, then deploy that version with `deploy_site_version`. Preserve the public audience.
6. Confirm successful deployment and test the public HTTPS link.
7. Push the same source commit to the public GitHub repository. Never push credentials or runtime data.

## Independent free static hosting

The app can be hosted on any HTTPS static service that supports individual files of at least 22 MB (the bundled vision WebAssembly assets). Check the provider's current free-tier limits before selecting it; do not enable a paid plan without approval.

```sh
npm ci
npm test
npm run build
```

On Linux builders, preserve the included `.npmrc` or set `ONNXRUNTIME_NODE_INSTALL_CUDA=skip` during installation. This avoids downloading server-side GPU binaries that this browser-only app never uses.

Upload **all** of `dist/` to the root path of the chosen domain. Retain the exact `assets/`, `ocr/`, `onnx/`, and `samples/` folders. Serve `.wasm` as `application/wasm`; most static hosts do this automatically. Do not open `index.html` over `file://`.

The build assumes `/` is the base path. A subdirectory deployment such as `user.github.io/repo/` needs the base path and absolute worker/sample URLs adjusted. Use a root-domain deployment for the simplest setup.

Deployments to a different origin use a separate browser database. Export a backup before migrating and restore it on the new origin. This is expected browser isolation, not data loss on the previous site.

## Costs

Stillroom has no per-image, OCR, or model inference charge. All computation occurs on the visitor's device. No paid services were configured for this release. The site itself remains subject to the hosting account's quotas and policy. Model/language data is downloaded from public upstream services on first use. Photo analysis uses pinned Florence-2 q8 weights (about 275 MB) and the website-hosted standard ONNX runtime (about 11 MB). CLIP visual search is a separate optional download. Do not remove `dist/onnx/`: both visual workers use it to avoid loading the larger JSEP runtime.
