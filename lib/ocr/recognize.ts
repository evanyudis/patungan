import { parseReceipt, type ParsedReceipt } from "./parse";

export type RecognizeHooks = {
  onProgress: (ratio: number) => void;
  isCancelled: () => boolean;
  onWorker: (worker: { terminate: () => Promise<unknown> }) => void;
};

export async function recognizeReceipt(file: Blob, hooks: RecognizeHooks): Promise<ParsedReceipt> {
  const { preprocess } = await import("./preprocess");
  const image = await preprocess(file);
  if (hooks.isCancelled()) throw new DOMException("Dibatalkan", "AbortError");
  if (typeof WebAssembly === "undefined") throw new Error("WebAssembly tidak tersedia");
  const { createWorker, PSM } = await import("tesseract.js");
  const worker = await createWorker("ind+eng", 1, {
    workerPath: "/tesseract/worker.min.js",
    corePath: "/tesseract",
    langPath: "/tesseract",
    workerBlobURL: false,
    gzip: true,
    logger: (message) => {
      const progress = typeof message.progress === "number" ? message.progress : 0;
      if (message.status === "recognizing text") hooks.onProgress(0.4 + progress * 0.6);
      else if (message.status.includes("language") || message.status.includes("traineddata")) hooks.onProgress(0.15 + progress * 0.25);
      else hooks.onProgress(Math.min(0.15, progress * 0.15));
    },
  });
  hooks.onWorker(worker);
  if (hooks.isCancelled()) {
    await worker.terminate();
    throw new DOMException("Dibatalkan", "AbortError");
  }
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, user_defined_dpi: "300" });
  const result = await worker.recognize(image);
  const parsed = parseReceipt(result.data.text ?? "");
  const lines = result.data.blocks?.flatMap((block) => block.paragraphs?.flatMap((paragraph) => paragraph.lines ?? []) ?? []) ?? [];
  for (const item of parsed.items) {
    const line = lines.find((entry) => entry.text?.includes(item.label.slice(0, Math.min(8, item.label.length))));
    if (line && typeof line.confidence === "number" && line.confidence < item.confidence) item.confidence = Math.round(line.confidence);
  }
  await worker.terminate();
  return parsed;
}

export { prefetchReader } from "./prefetch";

export async function tesseractCached() {
  if (!("caches" in globalThis)) return false;
  const keys = await caches.keys();
  for (const key of keys) {
    const cache = await caches.open(key);
    if (await cache.match("/tesseract/ind.traineddata.gz")) return true;
  }
  return false;
}
