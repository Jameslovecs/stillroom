import { mkdir, copyFile, readdir } from 'node:fs/promises';
await mkdir('public/ocr/core', { recursive: true });
await copyFile('node_modules/tesseract.js/dist/worker.min.js', 'public/ocr/worker.min.js');
for (const f of await readdir('node_modules/tesseract.js-core'))
  if (/\.wasm(?:\.js)?$/.test(f))
    await copyFile('node_modules/tesseract.js-core/' + f, 'public/ocr/core/' + f);

// Use the standard, matching-version WASM runtime for browser-local image models.
// Avoid the JSEP runtime's extra WebKit memory overhead on phones.
await mkdir('public/onnx', { recursive: true });
for (const file of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'])
  await copyFile('node_modules/onnxruntime-web/dist/' + file, 'public/onnx/' + file);
