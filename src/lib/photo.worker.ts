import {
  AutoProcessor,
  Florence2ForConditionalGeneration,
  RawImage,
  env,
} from '@huggingface/transformers';
import { PHOTO_MODEL, PHOTO_REVISION } from './photo-model';
env.allowLocalModels = false;
env.backends.onnx.wasm!.numThreads = 1;
env.backends.onnx.wasm!.wasmPaths = {
  mjs: new URL('/onnx/ort-wasm-simd-threaded.mjs', self.location.origin).href,
  wasm: new URL('/onnx/ort-wasm-simd-threaded.wasm', self.location.origin).href,
};
let model: any, processor: any;
const downloads = new Map<string, { loaded: number; total: number }>();
const weightBytes: Record<string, number> = {
  'onnx/embed_tokens_quantized.onnx': 39400000,
  'onnx/vision_encoder_quantized.onnx': 94000000,
  'onnx/encoder_model_quantized.onnx': 43700000,
  'onnx/decoder_model_merged_quantized.onnx': 97800000,
};
function progress(p: any) {
  if (p.file && p.status === 'progress')
    downloads.set(p.file, { loaded: p.loaded || 0, total: p.total || weightBytes[p.file] || 0 });
  if (p.file && p.status === 'done')
    downloads.set(p.file, {
      loaded: weightBytes[p.file] || downloads.get(p.file)?.total || 0,
      total: weightBytes[p.file] || downloads.get(p.file)?.total || 0,
    });
  const loaded = [...downloads.values()].reduce((sum, d) => sum + d.loaded, 0);
  const total = Math.max(
    275000000,
    [...downloads.values()].reduce((sum, d) => sum + d.total, 0),
  );
  self.postMessage({
    type: 'progress',
    progress: Math.min(99, Math.round((loaded / total) * 100)),
    file: p.file || '',
    loaded,
    total,
  });
}
self.onmessage = async (e: MessageEvent) => {
  const { id, type, blob } = e.data;
  try {
    if (type === 'init') {
      processor = await AutoProcessor.from_pretrained(PHOTO_MODEL, {
        revision: PHOTO_REVISION,
        progress_callback: progress,
      });
      model = await Florence2ForConditionalGeneration.from_pretrained(PHOTO_MODEL, {
        revision: PHOTO_REVISION,
        dtype: 'q8',
        device: 'wasm',
        progress_callback: progress,
      });
      self.postMessage({ id, type: 'ready' });
    } else if (type === 'caption') {
      const image = await RawImage.fromBlob(blob);
      const tiny = await image.resize(128, 128);
      const pixels = tiny.data,
        channels = tiny.channels;
      let brightness = 0,
        dark = 0,
        bright = 0;
      for (let i = 0; i < pixels.length; i += channels) {
        const y =
          channels < 3
            ? pixels[i]
            : 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
        brightness += y;
        if (y < 25) dark++;
        if (y > 245) bright++;
      }
      const count = pixels.length / channels;
      const task = '<DETAILED_CAPTION>';
      const inputs = await processor(image, processor.construct_prompts(task));
      const ids = await model.generate({
        ...inputs,
        max_new_tokens: 80,
        num_beams: 1,
        do_sample: false,
        no_repeat_ngram_size: 3,
      });
      const generated = processor.batch_decode(ids, { skip_special_tokens: false })[0];
      const result = processor.post_process_generation(generated, task, image.size);
      self.postMessage({
        id,
        type: 'result',
        caption: result[task],
        quality: {
          brightness: brightness / count / 255,
          darkFraction: dark / count,
          brightFraction: bright / count,
        },
      });
    }
  } catch (error) {
    self.postMessage({
      id,
      type: 'error',
      message: error instanceof Error ? error.message : 'Photo analysis failed.',
    });
  }
};
