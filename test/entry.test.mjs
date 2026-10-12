import assert from "node:assert/strict";
import { test } from "node:test";
import { applyRowPatch, formatRupiah, parseQtyLabel, parseRupiah, withoutRow } from "../lib/entry.ts";

test("rupiah paste strips currency, thousands dots, and a decimal tail", () => {
  assert.equal(parseRupiah("Rp 25.000,00"), 25000);
  assert.equal(parseRupiah("25.000"), 25000);
  assert.equal(parseRupiah("25000"), 25000);
  assert.equal(parseRupiah(""), 0);
  assert.equal(formatRupiah(25000), "25.000");
  assert.equal(formatRupiah(0), "");
});

test("quantity prefix and suffix come off the item name", () => {
  assert.deepEqual(parseQtyLabel("2x Es Teh"), { quantity: 2, label: "Es Teh" });
  assert.deepEqual(parseQtyLabel("Es Teh x2"), { quantity: 2, label: "Es Teh" });
  assert.equal(parseQtyLabel("Es Teh"), null);
});

test("editing one row keeps the other row objects and does not invent a blank row", () => {
  const first = { id: "a", label: "Nasi", amount: 10000, quantity: 1, people: [] };
  const second = { id: "b", label: "", amount: 0, quantity: 1, people: [] };
  const next = applyRowPatch([first, second], "b", { label: "Teh" });
  assert.equal(next[0], first);
  assert.equal(next[1].label, "Teh");
  assert.equal(next.length, 2);
  const kept = withoutRow(next, "a");
  assert.deepEqual(kept.map((item) => item.id), ["b"]);
  assert.equal(withoutRow(kept, "b").length, 0);
});
