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
    if (name === "10-sushi-ippachi.txt") {
      assert.match(parsed.merchant ?? "", /SUSHI|IPPACHI/i);
      assert.equal(parsed.service?.pct, 7);
      assert.equal(parsed.tax?.pct, 10);
      assert.ok(parsed.total != null && Math.abs(parsed.total - 694500) <= 100);
    }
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
  assert.deepEqual(aliases.service, { pct: 5 });
  assert.deepEqual(aliases.tax, { pct: 10 });
  assert.equal(aliases.total, 50000);

  const oddFee = parseReceipt(`Nasi goreng 100.000
Service 20.000
Tax 3.000
Total 123.000`);
  assert.deepEqual(oddFee.service, { amount: 20000 });
  assert.deepEqual(oddFee.tax, { amount: 3000 });
  assert.equal(oddFee.items.length, 1);

  const nearMiss = parseReceipt(`Nasi goreng 100.000
Service 7.200
Total 107.200`);
  assert.deepEqual(nearMiss.service, { amount: 7200 });
});

test("sushi ippachi header noise stays off the menu and tax1 is pajak", () => {
  const text = `SUSHI IPPACHI RESTAURANT
WISMA 46 KOTA BNI GF
JL. JEND SUDIRMAN KAV.1
POS: cashier  Cashier: AYU
Print Cnt:1
Server: AFRI PAX: 1
Jan 16, 2023 1:03:13 PM
TBL S8
cr ME PAC ID EE TALE ANT
dl. END SUBURMAN KA 1
: Jan 16, 2023 1:03:13 P 1
SIE 1 CHIRASHI SPECIAL SUSHI 580,000
BE 1 OCHA REFILL 10,000
Total Item : 2
Total Qty : 2
Subtotal 590,000
Service charge 41,300
J a 6.310
Tax1 63,130
Total 694,500
Printed Jan 16, 2023 1:16:02 PM
THANK YOU`;
  const parsed = parseReceipt(text);
  assert.equal(parsed.merchant, "SUSHI IPPACHI RESTAURANT");
  assert.equal(parsed.date, "16/01/2023");
  assert.deepEqual(parsed.items.map(({ label, qty, unit }) => ({ label, qty, unit })), [
    { label: "CHIRASHI SPECIAL SUSHI", qty: 1, unit: 580000 },
    { label: "OCHA REFILL", qty: 1, unit: 10000 },
  ]);
  assert.equal(parsed.items.reduce((sum, item) => sum + item.qty * item.unit, 0), 590000);
  assert.deepEqual(parsed.service, { pct: 7 });
  assert.deepEqual(parsed.tax, { pct: 10 });
  assert.ok(parsed.total != null && Math.abs(parsed.total - 694500) <= 100);
  assert.deepEqual(parsed.warnings, []);

  const addressOnly = parseReceipt(`WISMA 46 KOTA BNI GF
JL. JEND SUDIRMAN KAV.1
Nasi goreng 25.000
Total 25.000`);
  assert.equal(addressOnly.merchant, undefined);

  const garbagePlace = parseReceipt(`cr ME PAC ID EE TALE ANT
SIE 1 CHIRASHI SPECIAL SUSHI 580,000
Total 580,000`);
  assert.equal(garbagePlace.merchant, undefined);
  assert.equal(garbagePlace.items[0].label, "CHIRASHI SPECIAL SUSHI");

  for (const label of ["Tax1", "Tax 1", "Tax2", "TAX10%", "VAT", "PB 1", "PBJT", "Tax!", "a Tax!", "Taxl", "Tax|", "TaxI", "Ta x1"]) {
    const fee = parseReceipt(`Nasi goreng 100.000\n${label} 63,130\nTotal 163.130`);
    assert.equal(fee.tax?.amount, 63130, label);
    assert.equal(fee.items.length, 1, label);
    assert.equal(fee.items[0].label, "Nasi goreng", label);
  }

  const indonesian = parseReceipt(`Warung Sederhana
16 Januari 2023
Nasi goreng 25.000
Total 25.000`);
  assert.equal(indonesian.date, "16/01/2023");
  assert.equal(indonesian.merchant, "Warung Sederhana");

  const printedBasis = parseReceipt(`Nasi 100.000
Subtotal 590.000
Service charge 41.300
Tax1 63.130
Total 694.500`);
  assert.equal(printedBasis.items.length, 1);
  assert.deepEqual(printedBasis.warnings, []);

  const splitTax = parseReceipt(`Nasi goreng 100.000
Tax!
63,130
Total 163.130`);
  assert.equal(splitTax.items.length, 1);
  assert.equal(splitTax.tax?.amount, 63130);
});
