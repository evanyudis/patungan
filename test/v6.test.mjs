import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { duplicateSelectors } from "../scripts/check-css-dupes.mjs";
import { formatPriceEdit } from "../lib/price-format.ts";
import { waitForReceiptFont } from "../lib/receipt-font-gate.ts";

test("price edits preserve the digit position from the right", () => {
  assert.deepEqual(formatPriceEdit("35000", 5), { value: 35000, formatted: "35.000", caret: 6 });
  assert.deepEqual(formatPriceEdit("357.000", 3), { value: 357000, formatted: "357.000", caret: 3 });
  assert.deepEqual(formatPriceEdit("3.000", 1), { value: 3000, formatted: "3.000", caret: 1 });
  assert.deepEqual(formatPriceEdit("", 0), { value: 0, formatted: "", caret: 0 });
});

test("font loading settles within 1.6 seconds even when the font promise hangs", async () => {
  const start = performance.now();
  assert.equal(await waitForReceiptFont(() => new Promise(() => {})), false);
  assert(performance.now() - start < 1600);
  assert.equal(await waitForReceiptFont(async () => [{}]), true);
  assert.equal(await waitForReceiptFont(async () => []), false);
  assert.equal(await waitForReceiptFont(async () => { throw new Error("Blocked font"); }), false);
});

test("the CSS check rejects repeated selectors and permits media alternatives", async () => {
  assert.deepEqual(duplicateSelectors(".paper { opacity: 1; } .paper { color: black; }"), [".paper"]);
  assert.deepEqual(duplicateSelectors(".paper {} @media print { .paper {} }"), []);
  assert.deepEqual(duplicateSelectors(await readFile("app/globals.css", "utf8")), []);
});

test("print skip handlers only observe intentional gestures and settle final ink", async () => {
  const source = await readFile("components/craft/receipt-printer.tsx", "utf8");
  assert(!source.includes('addEventListener("scroll"'));
  for (const event of ["wheel", "touchmove", "keydown"]) assert(source.includes(`addEventListener("${event}"`));
  assert(source.includes("animation.finish()"));
  assert(!source.includes("clipPath"));
  assert(source.includes('"Struk siap."'));
});
