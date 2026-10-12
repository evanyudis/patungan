import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadComponent } from "./load-component.mjs";

test("price input supports controlled and uncontrolled values and retains input semantics", async () => {
  const cache = new URL("../node_modules/.cache/", import.meta.url);
  await mkdir(cache, { recursive: true });
  const directory = await mkdtemp(join(cache.pathname, "price-test-"));
  try {
    const { PriceInput } = await import(await loadComponent("components/app/price-input.tsx", directory));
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
