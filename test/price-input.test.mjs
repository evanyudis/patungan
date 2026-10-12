import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

test("price input supports controlled and uncontrolled values and retains input semantics", async () => {
  const cache = new URL("../node_modules/.cache/", import.meta.url);
  await mkdir(cache, { recursive: true });
  const directory = await mkdtemp(join(cache.pathname, "price-test-"));
  try {
    const file = join(directory, "price.mjs");
    const source = await readFile(new URL("../components/app/price-input.tsx", import.meta.url), "utf8");
    await writeFile(file, ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext } }).outputText);
    const { PriceInput } = await import(pathToFileURL(file).href);
    for (const mode of [{ value: 35000 }, { defaultValue: 35000 }]) {
      const html = renderToStaticMarkup(createElement(PriceInput, { ...mode, id: "price", "aria-labelledby": "price-label", disabled: true }));
      assert(html.includes('value="35.000"'));
      assert(html.includes('inputMode="numeric"'));
      assert(html.includes('aria-labelledby="price-label"'));
      assert(html.includes('id="price"'));
      assert(html.includes('disabled=""'));
      assert(html.includes('aria-hidden="true">Rp'));
    }
  } finally { await rm(directory, { recursive: true, force: true }); }
});
