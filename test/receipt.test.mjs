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
    assert(!html.includes("thermal-qr"));
    assert(!html.includes("Struk panjang"));
    assert(html.includes(`aria-label="${currency.format(result.roundedTotal)}"`));
    assert(html.includes('aria-hidden="true" class="rolling-char'));
    assert.doesNotThrow(() => renderToStaticMarkup(createElement(PrintedReceipt, { state: initialState, result: calculateSplit(initialState), href: "" })));
    const withTransfer = {
      ...state,
      collectorName: "Raka",
      destinations: [
        { id: "bca", method: "bca", account: "1234567890", holder: "Raka Putra" },
        { id: "gp", method: "gopay", account: "081234567890" },
      ],
    };
    const shared = renderToStaticMarkup(createElement(PrintedReceipt, { state: withTransfer, result: calculateSplit(withTransfer), href: "https://patungan.test/?s=bill&step=6" }));
    assert(!shared.includes("Ditagih oleh"));
    assert(!shared.includes("Penagih"));
    assert(shared.includes("Transfer ke"));
    assert(shared.includes("123 456 7890"));
    assert(shared.includes("a.n. Raka Putra"));
    assert(shared.includes("0812 3456 7890"));
    assert.equal((shared.match(/thermal-copy/g) ?? []).length, 2);
    const local = renderToStaticMarkup(createElement(PrintedReceipt, { state: withTransfer, result: calculateSplit(withTransfer), href: "" }));
    assert(local.includes("Transfer ke"));
    assert.equal((local.match(/thermal-copy/g) ?? []).length, 0);
    assert(!local.includes("thermal-qr"));

    const boxState = {
      ...initialState,
      taxPct: 10,
      servicePct: 5,
      payerId: "a",
      people: [{ id: "a", name: "A" }],
      items: [{ id: "box", label: "Box", amount: 131000, quantity: 1, people: ["a"] }],
    };
    const box = calculateSplit(boxState);
    const boxHtml = renderToStaticMarkup(createElement(PrintedReceipt, { state: boxState, result: box, href: "" }));
    assert.equal(box.roundedTotal, 151305);
    assert.equal(box.shares[0].service, 6550);
    assert.equal(box.shares[0].tax, 13755);
    assert(boxHtml.includes("+ PB1 10% · Service 5%"));
    assert(boxHtml.includes(currency.format(151305)));
    assert(boxHtml.includes(`aria-label="${currency.format(151305)}"`));

    const printedState = { ...boxState, serviceAmount: 7000, taxAmount: 11000, items: [{ id: "sate", label: "Sate", amount: 100000, quantity: 1, people: ["a"] }] };
    const printed = calculateSplit(printedState);
    const printedHtml = renderToStaticMarkup(createElement(PrintedReceipt, { state: printedState, result: printed, href: "" }));
    assert.equal(printed.roundedTotal, 118000);
    assert.equal(printed.shares[0].service, 7000);
    assert.equal(printed.shares[0].tax, 11000);
    assert(printedHtml.includes(currency.format(118000)));
    assert(printedHtml.includes("Service 5%"));
    assert(printedHtml.includes("PB1 10%"));
  } finally { await rm(directory, { recursive: true, force: true }); }
});
