import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateSplit, decodeState, encodeState } from "../lib/split.ts";

test("rounding remainder goes to payer", () => {
  const state = {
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
