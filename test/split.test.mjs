import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateSplit, decodeState, encodeState, initialState, restorePerson } from "../lib/split.ts";

const firstPerson = { id: "a", name: "A" };
const soloState = { ...initialState, people: [firstPerson], payerId: "a" };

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
    }),
  );

  const decoded = decodeState(legacy);
  assert.equal(decoded?.mode, "perItem");
  assert.equal(decoded?.items[0].amount, 80000);
  assert.equal("paid" in decoded, false);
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
  const previous = { ...initialState, people: [firstPerson, person], items: [{ id: "i", label: "Sate", amount: 100, people: ["a", "b"] }] };
  const current = { ...previous, total: 200, people: [firstPerson, { id: "c", name: "C" }], items: [{ ...previous.items[0], amount: 250, people: ["a", "c"] }] };
  const restored = restorePerson(current, previous, person);
  assert.equal(restored.total, 200);
  assert.equal(restored.items[0].amount, 250);
  assert.deepEqual(restored.people.map((entry) => entry.id), ["a", "b", "c"]);
  assert.deepEqual(restored.items[0].people, ["a", "c", "b"]);
});

test("invalid and duplicate-id links are rejected", () => {
  assert.equal(decodeState("%bad"), null);
  assert.equal(decodeState(encodeURIComponent("null")), null);
  assert.equal(decodeState(encodeState({ ...initialState, people: [firstPerson, firstPerson] })), null);
});


test("undo restores the removed payer unless another payer was selected", () => {
  const payer = { id: "b", name: "B" };
  const previous = { ...initialState, payerId: "b", people: [firstPerson, payer, { id: "c", name: "C" }] };
  const current = { ...previous, payerId: "a", people: previous.people.filter((person) => person.id !== "b") };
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
  const result = calculateSplit({ ...soloState, mode: "even", total: 115000, servicePct: 5, taxPct: 10, serviceIncluded: true, taxIncluded: true });
  assert.equal(result.roundedTotal, 115000);
  assert.equal(Math.round(result.shares[0].service), 5000);
  assert.equal(Math.round(result.shares[0].tax), 10000);
  assert.equal(result.shares[0].rounded, 115000);
});

test("tax included and service added uses the pre-fee menu base", () => {
  const result = calculateSplit({ ...soloState, mode: "even", total: 110000, servicePct: 5, taxPct: 10, taxIncluded: true, serviceIncluded: false });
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

test("v3 receipt metadata, included fees, and quantities survive URL sharing", () => {
  const state = { ...initialState, eventName: "Makan malam · Senayan", taxPct: 10, servicePct: 5, taxIncluded: true, serviceIncluded: false, printedAt: "2026-10-12T11:30:00.000Z", receiptId: "STRUK-01", items: [{ id: "i", label: "Nasi goreng", amount: 50000, quantity: 2, people: ["aku"] }] };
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


test("old links with paid status still open and discard the removed capability", () => {
  const legacy = { ...initialState, people: [{ id: "aku", name: "Aku" }], payerId: "aku", mode: "even", total: 100, paid: { aku: true } };
  for (const encoded of [encodeURIComponent(JSON.stringify(legacy)), encodeState(legacy)]) {
    const decoded = decodeState(encoded);
    assert.equal("paid" in decoded, false);
    assert.equal(calculateSplit(decoded).roundedTotal, 100);
    assert.equal("paid" in calculateSplit(decoded).shares[0], false);
  }
});


test("fresh bills have no implicit participant or item assignment", () => {
  assert.deepEqual(initialState.people, []);
  assert.equal(initialState.payerId, "");
  assert.deepEqual(initialState.items[0].people, []);
  const empty = calculateSplit(initialState);
  assert.deepEqual(empty.shares, []);
  assert.equal(empty.payer, null);
  assert.equal(empty.remainder, 0);
  assert.deepEqual(calculateSplit({ ...initialState, total: 100, mode: "even" }).shares, []);
});

test("the second participant receives only a nonnegative rounding remainder", () => {
  for (const total of [1, 101, 100001, 999999]) {
    for (const taxIncluded of [true, false]) {
      for (const serviceIncluded of [true, false]) {
        const result = calculateSplit({ ...initialState, mode: "even", total, taxPct: 10, servicePct: 5, taxIncluded, serviceIncluded,
          payerId: "b", people: [firstPerson, { id: "b", name: "B" }, { id: "c", name: "C" }] });
        assert(result.remainder >= 0);
        assert(result.shares.every((share) => share.rounded >= Math.floor(share.raw)));
        assert.equal(result.shares[0].rounded, Math.floor(result.shares[0].raw));
        assert.equal(result.shares[2].rounded, Math.floor(result.shares[2].raw));
        assert.equal(result.shares[1].rounded, Math.floor(result.shares[1].raw) + result.remainder);
        assert.equal(result.shares.reduce((sum, share) => sum + share.rounded, 0), result.roundedTotal);
      }
    }
  }
});

test("legacy Aku entries are ordinary participants and unknown payers fall back to the first", () => {
  const legacy = { ...initialState, mode: "even", total: 101, payerId: "missing", people: [{ id: "aku", name: "Aku" }, { id: "fara", name: "Fara" }] };
  for (const encoded of [encodeState(legacy), encodeURIComponent(JSON.stringify(legacy))]) {
    const state = decodeState(encoded);
    assert.equal(state.payerId, "aku");
    const result = calculateSplit(state);
    assert.equal(result.payer.id, "aku");
    assert.deepEqual(result.shares.map((share) => share.rounded), [51, 50]);
  }
  assert.equal(decodeState(encodeState({ ...initialState, payerId: "missing" })).payerId, "");
  const missingPayer = { ...initialState, people: [firstPerson, { id: "undefined", name: "Legacy name" }] };
  delete missingPayer.payerId;
  assert.equal(decodeState(encodeState(missingPayer)).payerId, "a");
});
