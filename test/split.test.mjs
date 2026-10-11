import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateSplit, decodeState, encodeState } from "../lib/split.ts";

test("rounding remainder goes to payer", () => {
  const state = {
    mode: "even",
    total: 100,
    taxPct: 0,
    servicePct: 0,
    payerId: "a",
    people: [
      { id: "a", name: "A" },
      { id: "b", name: "B" },
      { id: "c", name: "C" },
    ],
    items: [],
    paid: {},
  };

  const result = calculateSplit(state);

  assert.equal(result.roundedTotal, 100);
  assert.deepEqual(
    result.shares.map((share) => share.rounded),
    [34, 33, 33],
  );
});

test("URL state round-trips compact bill data", () => {
  const state = {
    mode: "perItem",
    total: 125000,
    taxPct: 10,
    servicePct: 5,
    payerId: "evan",
    people: [{ id: "evan", name: "Evan" }],
    items: [{ id: "kopi", label: "Kopi", amount: 25000, people: ["evan"] }],
    paid: { evan: true },
  };

  assert.deepEqual(decodeState(encodeState(state)), state);
});

test("even mode splits the manual total and ignores items", () => {
  const result = calculateSplit({
    mode: "even",
    total: 90000,
    taxPct: 10,
    servicePct: 0,
    payerId: "b",
    people: [
      { id: "a", name: "A" },
      { id: "b", name: "B" },
    ],
    items: [{ id: "kopi", label: "Kopi", amount: 1000, people: ["a"] }],
    paid: {},
  });

  assert.equal(result.roundedTotal, 99000);
  assert.deepEqual(
    result.shares.map((share) => share.rounded),
    [49500, 49500],
  );
});

test("legacy URL state decodes without mode", () => {
  const legacy = encodeURIComponent(
    JSON.stringify({
      total: 100000,
      taxPct: 0,
      servicePct: 0,
      payerId: "a",
      people: [{ id: "a", name: "A" }],
      items: [],
      paid: {},
    }),
  );

  assert.equal(decodeState(legacy)?.mode, "even");
});

test("legacy complete bill links still decode enough to show a receipt", () => {
  const legacy = encodeURIComponent(
    JSON.stringify({
      total: 0,
      taxPct: 10,
      servicePct: 5,
      payerId: "a",
      people: [
        { id: "a", name: "A" },
        { id: "b", name: "B" },
      ],
      items: [{ id: "makan", label: "Makan", amount: 80000, people: ["a", "b"] }],
      paid: { b: true },
    }),
  );

  const decoded = decodeState(legacy);
  assert.equal(decoded?.mode, "perItem");
  assert.equal(decoded?.items[0].amount, 80000);
  assert.equal(decoded?.paid.b, true);
});
