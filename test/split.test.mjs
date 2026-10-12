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
