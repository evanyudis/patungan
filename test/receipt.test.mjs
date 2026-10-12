import assert from "node:assert/strict";
import { mkdtemp, rm, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadComponent } from "./load-component.mjs";
import { calculateSplit, currency, initialState } from "../lib/split.ts";

test("receipt puts the group summary before collapsed details and names the real payer", async () => {
  const cache = new URL("../node_modules/.cache/", import.meta.url);
  await mkdir(cache, { recursive: true });
  const directory = await mkdtemp(join(cache.pathname, "receipt-test-"));
  try {
    const { PrintedReceipt } = await import(await loadComponent("components/app/printed-receipt.tsx", directory));
    const state = { ...initialState, mode: "even", total: 100001, payerId: "dimas", people: [{ id: "fara", name: "Fara" }, { id: "dimas", name: "Dimas" }, { id: "sari", name: "Sari" }] };
    const result = calculateSplit(state);
    const html = renderToStaticMarkup(createElement(PrintedReceipt, { state, result, href: "https://patungan.test/?s=bill&step=3" }));
    assert(!html.includes("PEMBULATAN"));
    assert(!html.includes("Setiap bagian dibulatkan"));
    assert(html.includes("Dibayar oleh"));
    assert(html.includes('title="Dimas"'));
    assert(html.indexOf("thermal-group-summary") < html.indexOf("Grand total"));
    assert(html.indexOf("Grand total") < html.indexOf('data-slot="accordion"'));
    assert(html.indexOf('data-slot="accordion"') < html.indexOf("Dibayar oleh"));
    assert.equal((html.match(/data-slot="accordion-trigger"/g) ?? []).length, 3);
    assert.equal((html.match(/aria-expanded="false"/g) ?? []).length, 4);
    assert(!html.includes("<details"));
    assert(html.includes(`aria-label="${currency.format(result.roundedTotal)}"`));
    assert(html.includes('aria-hidden="true" class="rolling-char'));
    assert.doesNotThrow(() => renderToStaticMarkup(createElement(PrintedReceipt, { state: initialState, result: calculateSplit(initialState), href: "" })));
  } finally { await rm(directory, { recursive: true, force: true }); }
});
