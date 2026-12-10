import {
  AutoTokenizer,
  AutoProcessor,
  CLIPTextModelWithProjection,
  CLIPVisionModelWithProjection,
  RawImage,
  env,
} from '@huggingface/transformers';
env.allowLocalModels = false;
env.backends.onnx.wasm!.numThreads = 1;
env.backends.onnx.wasm!.wasmPaths = {
  mjs: new URL('/onnx/ort-wasm-simd-threaded.mjs', self.location.origin).href,
  wasm: new URL('/onnx/ort-wasm-simd-threaded.wasm', self.location.origin).href,
};
const modelId = 'Xenova/clip-vit-base-patch32';
let tokenizer: any, processor: any, textModel: any, visionModel: any;
const progress = (p: any) => {
  if (p.status === 'progress')
    self.postMessage({ type: 'progress', file: p.file, progress: p.progress });
};
function norm(data: ArrayLike<number>) {
  const v = Array.from(data);
  const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => x / n);
}
self.onmessage = async (e: MessageEvent) => {
  const { id, type, blob, query } = e.data;
  try {
    if (type === 'init') {
      processor = await AutoProcessor.from_pretrained(modelId);
      tokenizer = await AutoTokenizer.from_pretrained(modelId);
      visionModel = await CLIPVisionModelWithProjection.from_pretrained(modelId, {
        dtype: 'q8',
        device: 'wasm',
        progress_callback: progress,
      });
      textModel = await CLIPTextModelWithProjection.from_pretrained(modelId, {
        dtype: 'q8',
        device: 'wasm',
        progress_callback: progress,
      });
      self.postMessage({ id, type: 'ready' });
    } else if (type === 'image') {
      const image = await RawImage.fromBlob(blob);
      const inputs = await processor(image);
      const output = await visionModel(inputs);
      self.postMessage({ id, type: 'result', embedding: norm(output.image_embeds.data) });
    } else if (type === 'query') {
      const input = tokenizer(query, { padding: true, truncation: true });
      const output = await textModel(input);
      self.postMessage({ id, type: 'result', embedding: norm(output.text_embeds.data) });
    }
  } catch (e) {
    self.postMessage({
      id,
      type: 'error',
      message: e instanceof Error ? e.message : 'Visual model failed.',
    });
  }
};
