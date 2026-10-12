import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateSplit, decodeState, encodeState, initialState, restorePerson } from "../lib/split.ts";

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


test("new bills keep fees off and empty people survive persistence", () => {
  assert.equal(initialState.taxPct, 0);
  assert.equal(initialState.servicePct, 0);
  const empty = { ...initialState, people: [], payerId: "" };
  assert.deepEqual(decodeState(encodeState(empty)), empty);
});

test("duplicate assignments do not charge a person twice", () => {
  const result = calculateSplit({ ...initialState, mode: "perItem", people: [{ id: "a", name: "A" }, { id: "b", name: "B" }], items: [{ id: "i", label: "Sate", amount: 101, people: ["a", "a", "b"] }], payerId: "b" });
  assert.deepEqual(result.shares.map((share) => share.rounded), [50, 51]);
  assert.deepEqual(result.shares[0].items, ["Sate"]);
  assert.equal(result.shares.reduce((sum, share) => sum + share.rounded, 0), result.roundedTotal);
});

test("undo restores only a removed person and preserves subsequent edits", () => {
  const person = { id: "b", name: "B" };
  const previous = { ...initialState, people: [...initialState.people, person], items: [{ id: "i", label: "Sate", amount: 100, people: ["aku", "b"] }], paid: { b: true } };
  const current = { ...previous, total: 200, people: [initialState.people[0], { id: "c", name: "C" }], items: [{ ...previous.items[0], amount: 250, people: ["aku", "c"] }], paid: { c: true } };
  const restored = restorePerson(current, previous, person);
  assert.equal(restored.total, 200);
  assert.equal(restored.items[0].amount, 250);
  assert.deepEqual(restored.people.map((entry) => entry.id), ["aku", "b", "c"]);
  assert.deepEqual(restored.items[0].people, ["aku", "c", "b"]);
  assert.deepEqual(restored.paid, { b: true, c: true });
});

test("invalid and duplicate-id links are rejected", () => {
  assert.equal(decodeState("%bad"), null);
  assert.equal(decodeState(encodeURIComponent("null")), null);
  assert.equal(decodeState(encodeState({ ...initialState, people: [initialState.people[0], initialState.people[0]] })), null);
});


test("undo restores the removed payer unless another payer was selected", () => {
  const payer = { id: "b", name: "B" };
  const previous = { ...initialState, payerId: "b", people: [...initialState.people, payer, { id: "c", name: "C" }] };
  const current = { ...previous, payerId: "aku", people: previous.people.filter((person) => person.id !== "b") };
  assert.equal(restorePerson(current, previous, payer).payerId, "b");
  assert.equal(restorePerson({ ...current, payerId: "c" }, previous, payer).payerId, "c");
});

test("quantities and shared items carry per-person service and tax", () => {
  const result = calculateSplit({ ...initialState, mode: "perItem", taxPct: 10, servicePct: 5, payerId: "a", people: [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }], items: [
    { id: "rice", label: "Nasi goreng", amount: 40000, quantity: 2, people: ["a", "b"] },
    { id: "tea", label: "Pitcher es teh", amount: 30000, quantity: 1, people: ["a", "b", "c"] },
  ] });
  assert.equal(result.base, 110000);
  assert.equal(result.roundedTotal, 126500);
  assert.deepEqual(result.shares.map((share) => share.rounded), [57500, 57500, 11500]);
  assert.equal(result.shares[0].subtotal, 50000);
  assert.equal(result.shares[0].service, 2500);
  assert.equal(result.shares[0].tax, 5000);
  assert.deepEqual(result.shares[0].lines[0], { id: "rice", label: "Nasi goreng", quantity: 2, divisor: 2, amount: 40000 });
});

test("included fees are itemized without charging them twice", () => {
  const result = calculateSplit({ ...initialState, mode: "even", total: 115000, servicePct: 5, taxPct: 10, serviceIncluded: true, taxIncluded: true });
  assert.equal(result.roundedTotal, 115000);
  assert.equal(Math.round(result.shares[0].service), 5000);
  assert.equal(Math.round(result.shares[0].tax), 10000);
  assert.equal(result.shares[0].rounded, 115000);
});

test("tax included and service added uses the pre-fee menu base", () => {
  const result = calculateSplit({ ...initialState, mode: "even", total: 110000, servicePct: 5, taxPct: 10, taxIncluded: true, serviceIncluded: false });
  assert.equal(result.roundedTotal, 115000);
  assert.equal(Math.round(result.shares[0].service), 5000);
  assert.equal(Math.round(result.shares[0].tax), 10000);
});

test("shared fractional totals reconcile to the payer after fees", () => {
  const result = calculateSplit({ ...initialState, mode: "perItem", servicePct: 5, taxPct: 10, payerId: "b", people: [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }], items: [{ id: "i", label: "Es teh", amount: 100, quantity: 1, people: ["a", "b", "c"] }] });
  assert.deepEqual(result.shares.map((share) => share.rounded), [38, 39, 38]);
  assert.equal(result.remainder, 1);
  assert.equal(result.shares.reduce((sum, share) => sum + share.rounded, 0), result.roundedTotal);
});

test("v3 receipt metadata, included fees, quantities and paid stamps survive URL sharing", () => {
  const state = { ...initialState, eventName: "Makan malam · Senayan", taxPct: 10, servicePct: 5, taxIncluded: true, serviceIncluded: false, printedAt: "2026-10-12T11:30:00.000Z", receiptId: "STRUK-01", paid: { aku: true }, items: [{ id: "i", label: "Nasi goreng", amount: 50000, quantity: 2, people: ["aku"] }] };
  const url = new URL("https://patungan.test");
  url.searchParams.set("s", encodeState(state));
  assert.deepEqual(decodeState(url.searchParams.get("s")), state);
});


test("v3 share URLs are compact and malformed base64 is rejected", () => {
  const state = { ...initialState, eventName: "Makan bersama keluarga 👪", items: [{ ...initialState.items[0], label: "Es teh", amount: 30000, quantity: 3 }] };
  const encoded = encodeState(state);
  assert(encoded.startsWith("v3."));
  assert.deepEqual(decodeState(encoded), state);
  assert(encoded.length < encodeURIComponent(JSON.stringify(state)).length);
  assert.equal(decodeState("v3.%broken"), null);
});


test("absent paid flags stay unpaid even when an old ID matches an object property", () => {
  const state = { ...initialState, mode: "even", total: 100, people: [{ id: "toString", name: "A" }], payerId: "toString", paid: {} };
  assert.equal(calculateSplit(state).shares[0].paid, false);
  const restored = restorePerson({ ...state, people: [] }, state, state.people[0]);
  assert.equal(restored.paid.toString, false);
});
