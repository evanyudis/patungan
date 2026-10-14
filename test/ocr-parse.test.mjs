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

test("summary lines, typos, and printed fee amounts stay off the menu", () => {
  const box = parseReceipt(`Warung Box
Nasi campur 131.000
Subtotal 131.000
Service 5%
PB1 10%
Total 151.305`);
  assert.deepEqual(box.items, [{ label: "Nasi campur", qty: 1, unit: 131000, confidence: 92 }]);
  assert.deepEqual(box.service, { pct: 5 });
  assert.deepEqual(box.tax, { pct: 10 });
  assert.equal(box.total, 151305);
  assert.deepEqual(box.warnings, []);

  const typos = parseReceipt(`Nasi campur 80.000
Es teh 51.000
SUBT0TAL 131.000
Servlce 5% 6.550
Serv1ce 5%
P B 1 10% 13.755
P.B.1 10%
S.C 5%
PPN 13.755
PEMBULATAN 500
ROUNDING 100
CASH 200.000
TUNAI 151.305
KEMBALI 48.695
CHANGE 1000
BAYAR 151.305
QRIS
DEBIT BCA 151.305
KARTU KREDIT 151.305
GRAND TOTAL 151.305`);
  assert.deepEqual(typos.items.map(({ label, qty, unit }) => ({ label, qty, unit })), [
    { label: "Nasi campur", qty: 1, unit: 80000 },
    { label: "Es teh", qty: 1, unit: 51000 },
  ]);
  assert.equal(typos.discount, undefined);
  assert.equal(typos.service?.pct, 5);
  assert.equal(typos.service?.amount, 6550);
  assert.equal(typos.tax?.pct, 10);
  assert.equal(typos.tax?.amount, 13755);
  assert.equal(typos.total, 151305);
  assert.deepEqual(typos.warnings, []);

  const explicit = parseReceipt(`Sate madu 100.000
SUB TOTAL 100.000
DISC 5.000
SC 5% 7.000
PAJAK 10% 11.000
Total 113.000`);
  assert.deepEqual(explicit.items.map(({ label, unit }) => ({ label, unit })), [{ label: "Sate madu", unit: 100000 }]);
  assert.equal(explicit.discount, 5000);
  assert.deepEqual(explicit.service, { pct: 5, amount: 7000 });
  assert.deepEqual(explicit.tax, { pct: 10, amount: 11000 });
  assert.equal(explicit.total, 113000);
  assert.deepEqual(explicit.warnings, []);

  const aliases = parseReceipt(`Kopi susu 28.000
Roti bakar 15.000
Svc 2.150
Tax/PB1 4.515
Jumlah 50.000`);
  assert.deepEqual(aliases.items.map((item) => item.label), ["Kopi susu", "Roti bakar"]);
  assert.deepEqual(aliases.service, { amount: 2150 });
  assert.deepEqual(aliases.tax, { amount: 4515 });
  assert.equal(aliases.total, 50000);
});
