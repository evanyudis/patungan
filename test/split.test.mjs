import assert from "node:assert/strict";
import { test } from "node:test";
import { assignEveryone, calculateSplit, decodeState, encodeState, initialState, personSubtotal, restorePerson, setPersonUnits, togglePerson } from "../lib/split.ts";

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
  assert.equal(result.roundedTotal, 127050);
  assert.deepEqual(result.shares.map((share) => share.rounded), [57750, 57750, 11550]);
  assert.equal(result.shares[0].subtotal, 50000);
  assert.equal(result.shares[0].service, 2500);
  assert.equal(result.shares[0].tax, 5250);
  assert.deepEqual(result.shares[0].lines[0], { id: "rice", label: "Nasi goreng", quantity: 1, divisor: 1, amount: 40000 });
  assert.deepEqual(result.shares[0].lines[1], { id: "tea", label: "Pitcher es teh", quantity: 1, divisor: 3, amount: 10000 });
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
  assert.equal(result.roundedTotal, 116);
  assert.deepEqual(result.shares.map((share) => share.rounded), [38, 40, 38]);
  assert.equal(result.remainder, 2);
  assert.equal(result.shares.reduce((sum, share) => sum + share.rounded, 0), result.roundedTotal);
});

test("v3 receipt metadata, included fees, and quantities survive URL sharing", () => {
  const state = { ...initialState, eventName: "Makan malam · Senayan", taxPct: 10, servicePct: 5, taxIncluded: true, serviceIncluded: false, printedAt: "2026-10-12T11:30:00.000Z", receiptId: "STRUK-01", items: [{ id: "i", label: "Nasi goreng", amount: 50000, quantity: 2, people: ["aku"] }] };
  const url = new URL("https://patungan.test");
  url.searchParams.set("s", encodeState(state));
  assert.deepEqual(decodeState(url.searchParams.get("s")), state);
});


test("v3 share URLs are compact and malformed base64 is rejected", () => {
  const state = { ...initialState, eventName: "Makan bersama keluarga 👪", items: [{ id: "teh", label: "Es teh", amount: 30000, quantity: 3, people: [] }] };
  const encoded = encodeState(state);
  assert(encoded.startsWith("v7."));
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
  assert.deepEqual(initialState.items, []);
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

test("discount is split pro-rata across three people", () => {
  const result = calculateSplit({
    ...initialState,
    discount: 12000,
    payerId: "a",
    people: [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }],
    items: [
      { id: "1", label: "A", amount: 60000, quantity: 1, people: ["a"] },
      { id: "2", label: "B", amount: 30000, quantity: 1, people: ["b"] },
      { id: "3", label: "C", amount: 30000, quantity: 1, people: ["c"] },
    ],
  });
  assert.equal(result.roundedTotal, 108000);
  assert.deepEqual(result.shares.map((share) => share.discount), [6000, 3000, 3000]);
  assert.deepEqual(result.shares.map((share) => share.rounded), [54000, 27000, 27000]);
  assert.equal(result.shares.reduce((sum, share) => sum + share.rounded, 0), result.roundedTotal);
});

test("discount combined with included tax stays inside the menu price", () => {
  const result = calculateSplit({
    ...initialState,
    mode: "even",
    total: 115000,
    discount: 11500,
    taxPct: 10,
    taxIncluded: true,
    payerId: "a",
    people: [{ id: "a", name: "A" }],
    items: [],
  });
  assert.equal(result.roundedTotal, 103500);
  assert.equal(result.shares[0].rounded, 103500);
  assert.equal(Math.round(result.shares[0].tax), 9409);
  assert.equal(result.shares[0].discount, 11500);
});

test("v3 links still decode after the v4 codec bump", () => {
  const state = { ...initialState, merchant: "Windy's", date: "10/01/2020", discount: 5000, eventName: "Makan" };
  const encoded = encodeState(state);
  assert.equal(encoded.slice(0, 3), "v7.");
  assert.deepEqual(decodeState(`v3.${encoded.slice(3)}`), state);
  assert.deepEqual(decodeState(`v4.${encoded.slice(3)}`), state);
  assert.deepEqual(decodeState(`v5.${encoded.slice(3)}`), state);
  assert.deepEqual(decodeState(`v6.${encoded.slice(3)}`), state);
  assert.deepEqual(decodeState(encoded), state);
});

test("bagi rata assigns every item to everyone", () => {
  const state = assignEveryone({
    ...initialState,
    payerId: "a",
    people: [{ id: "a", name: "A" }, { id: "b", name: "B" }],
    items: [
      { id: "1", label: "Nasi", amount: 20000, quantity: 1, people: [] },
      { id: "2", label: "Teh", amount: 10000, quantity: 1, people: ["a"] },
    ],
  });
  assert.deepEqual(state.items.map((item) => item.people), [["a", "b"], ["a", "b"]]);
  const result = calculateSplit(state);
  assert.deepEqual(result.shares.map((share) => share.rounded), [15000, 15000]);
});

test("PB1 is charged on subtotal minus discount plus service", () => {
  const people = [{ id: "a", name: "A" }];
  const box = calculateSplit({
    ...initialState,
    taxPct: 10,
    servicePct: 5,
    payerId: "a",
    people,
    items: [{ id: "box", label: "Box", amount: 131000, quantity: 1, people: ["a"] }],
  });
  assert.equal(box.roundedTotal, 151305);
  assert.equal(box.shares[0].service, 6550);
  assert.equal(box.shares[0].tax, 13755);
  assert.equal(box.shares[0].rounded, 151305);

  const discounted = calculateSplit({
    ...initialState,
    discount: 9000,
    taxPct: 10,
    servicePct: 5,
    payerId: "a",
    people,
    items: [{ id: "box", label: "Box", amount: 140000, quantity: 1, people: ["a"] }],
  });
  assert.equal(discounted.roundedTotal, 151305);
  assert.equal(discounted.shares[0].service, 6550);
  assert.equal(discounted.shares[0].tax, 13755);

  const printed = calculateSplit({
    ...initialState,
    taxPct: 10,
    servicePct: 5,
    taxAmount: 11000,
    serviceAmount: 7000,
    payerId: "a",
    people,
    items: [{ id: "sate", label: "Sate", amount: 100000, quantity: 1, people: ["a"] }],
  });
  assert.equal(printed.roundedTotal, 118000);
  assert.equal(printed.shares[0].service, 7000);
  assert.equal(printed.shares[0].tax, 11000);
});

test("a rupiah tax splits pro-rata and the remainder stays with the payer", () => {
  const state = {
    ...initialState,
    taxAmount: 1,
    serviceAmount: 0,
    payerId: "a",
    people: [{ id: "a", name: "A" }, { id: "b", name: "B" }],
    items: [
      { id: "1", label: "Nasi", amount: 10000, quantity: 1, people: ["a"] },
      { id: "2", label: "Teh", amount: 10000, quantity: 1, people: ["b"] },
    ],
  };
  const result = calculateSplit(state);
  assert.equal(result.roundedTotal, 20001);
  assert.equal(result.remainder, 1);
  assert.deepEqual(result.shares.map((share) => share.rounded), [10001, 10000]);
  const percent = calculateSplit({ ...state, taxAmount: 0, taxPct: 10 });
  assert.equal(percent.roundedTotal, 22000);
  assert.deepEqual(percent.shares.map((share) => share.rounded), [11000, 11000]);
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

test("multi-quantity items split into whole units and a shared single unit stays a fraction", () => {
  const people = [{ id: "evan", name: "Evan" }, { id: "fara", name: "Fara" }];
  const even = calculateSplit({
    ...initialState,
    payerId: "evan",
    people,
    items: [{ id: "tea", label: "ice tea", amount: 12000, quantity: 2, people: ["evan", "fara"] }],
  });
  assert.deepEqual(even.shares.map((share) => share.lines[0]), [
    { id: "tea", label: "ice tea", quantity: 1, divisor: 1, amount: 12000 },
    { id: "tea", label: "ice tea", quantity: 1, divisor: 1, amount: 12000 },
  ]);
  const uneven = calculateSplit({
    ...initialState,
    payerId: "evan",
    people,
    items: [{ id: "tea", label: "ice tea", amount: 12000, quantity: 3, people: ["evan", "fara"], units: { evan: 2, fara: 1 } }],
  });
  assert.deepEqual(uneven.shares.map((share) => [share.lines[0].quantity, share.lines[0].amount]), [[2, 24000], [1, 12000]]);
  const fraction = calculateSplit({
    ...initialState,
    payerId: "evan",
    people,
    items: [{ id: "nasi", label: "nasi goreng", amount: 20000, quantity: 1, people: ["evan", "fara"] }],
  });
  assert.deepEqual(fraction.shares[0].lines[0], { id: "nasi", label: "nasi goreng", quantity: 1, divisor: 2, amount: 10000 });
});

test("tapping a person on a multi-quantity item shares units evenly and keeps the extra with the first", () => {
  const item = { id: "tea", label: "ice tea", amount: 12000, quantity: 3, people: [] };
  const evan = togglePerson(item, "evan");
  assert.deepEqual(evan.units, { evan: 3 });
  const both = togglePerson(evan, "fara");
  assert.deepEqual(both.people, ["evan", "fara"]);
  assert.deepEqual(both.units, { evan: 2, fara: 1 });
  const adjusted = setPersonUnits(both, "evan", 1);
  assert.deepEqual(adjusted.units, { evan: 1, fara: 1 });
  assert.equal(personSubtotal({ ...initialState, people: [], items: [adjusted] }, "evan"), 12000);
  const encoded = encodeState({ ...initialState, payerId: "evan", people: [{ id: "evan", name: "Evan" }, { id: "fara", name: "Fara" }], items: [both] });
  assert.equal(encoded.startsWith("v7."), true);
  assert.deepEqual(decodeState(encoded).items[0].units, { evan: 2, fara: 1 });
  const legacy = { ...initialState, payerId: "evan", people: [{ id: "evan", name: "Evan" }, { id: "fara", name: "Fara" }], items: [{ id: "tea", label: "ice tea", amount: 12000, quantity: 2, people: ["evan", "fara"] }] };
  const opened = decodeState(`v6.${encodeState(legacy).slice(3)}`);
  assert.equal(opened.items[0].units, undefined);
  assert.deepEqual(calculateSplit(opened).shares.map((share) => share.lines[0].quantity), [1, 1]);
});
