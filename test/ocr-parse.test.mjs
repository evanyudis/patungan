import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";
import { parseReceipt } from "../lib/ocr/parse.ts";

const directory = new URL("./fixtures/receipts/", import.meta.url);

test("receipt fixtures parse items, fees, and warnings", async () => {
  const names = (await readdir(directory)).filter((name) => name.endsWith(".txt")).sort();
  assert(names.length >= 8);
  for (const name of names) {
    const text = await readFile(new URL(name, directory), "utf8");
    const expected = JSON.parse(await readFile(new URL(name.replace(/\.txt$/, ".json"), directory), "utf8"));
    const started = performance.now();
    const parsed = parseReceipt(text);
    assert(performance.now() - started < 5, `${name} took too long`);
    assert.deepEqual(parsed.items.map(({ label, qty, unit, confidence }) => (
      expected.items.some((item) => item.confidence != null)
        ? { label, qty, unit, confidence }
        : { label, qty, unit }
    )), expected.items, name);
    assert.equal(parsed.discount, expected.discount, name);
    assert.deepEqual(parsed.tax, expected.tax, name);
    assert.deepEqual(parsed.service, expected.service, name);
    assert.equal(parsed.taxIncluded, expected.taxIncluded, name);
    assert.equal(parsed.total, expected.total, name);
    assert.deepEqual(parsed.warnings, expected.warnings, name);
    if (expected.merchant) assert.equal(parsed.merchant, expected.merchant, name);
    if (expected.date) assert.equal(parsed.date, expected.date, name);
  }
});

test("garbage OCR text does not throw", () => {
  assert.deepEqual(parseReceipt("??? \n\n  \t").items, []);
});
