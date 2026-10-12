import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { calculateSplit, currency, initialState } from "../lib/split.ts";

test("receipt puts the group summary before collapsed details and names the real payer", async () => {
  const cache = new URL("../node_modules/.cache/", import.meta.url);
  await mkdir(cache, { recursive: true });
  const directory = await mkdtemp(join(cache.pathname, "receipt-test-"));
  try {
    const rollingPath = join(directory, "rolling.mjs");
    const receiptPath = join(directory, "receipt.mjs");
    const transpile = (source) => ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext } }).outputText;
    await writeFile(rollingPath, transpile(await readFile(new URL("../components/craft/rolling-number.tsx", import.meta.url), "utf8")));
    const source = (await readFile(new URL("../components/app/printed-receipt.tsx", import.meta.url), "utf8"))
      .replace('"@/components/craft/rolling-number"', JSON.stringify(pathToFileURL(rollingPath).href))
      .replace('"@/lib/split"', JSON.stringify(new URL("../lib/split.ts", import.meta.url).href));
    await writeFile(receiptPath, transpile(source));
    const { PrintedReceipt } = await import(pathToFileURL(receiptPath).href);
    const state = { ...initialState, mode: "even", total: 100001, payerId: "dimas", people: [{ id: "fara", name: "Fara" }, { id: "dimas", name: "Dimas" }, { id: "sari", name: "Sari" }] };
    const result = calculateSplit(state);
    const html = renderToStaticMarkup(createElement(PrintedReceipt, { state, result, href: "https://patungan.test/?s=bill&step=3" }));
    assert(!html.includes("PEMBULATAN"));
    assert(!html.includes("Setiap bagian dibulatkan"));
    assert(html.includes("Dibayar oleh"));
    assert(html.includes('title="Dimas"'));
    assert(html.indexOf("thermal-group-summary") < html.indexOf("Grand total"));
    assert(html.indexOf("Grand total") < html.indexOf("<details"));
    assert(html.indexOf("<details") < html.indexOf("Dibayar oleh"));
    assert.equal((html.match(/<details /g) ?? []).length, 3);
    assert(!/<details[^>]*\bopen[=\s>]/u.test(html));
    assert(html.includes(`aria-label="${currency.format(result.roundedTotal)}"`));
    assert(html.includes('aria-hidden="true" class="rolling-char'));
    assert.doesNotThrow(() => renderToStaticMarkup(createElement(PrintedReceipt, { state: initialState, result: calculateSplit(initialState), href: "" })));
  } finally { await rm(directory, { recursive: true, force: true }); }
});
