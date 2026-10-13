import assert from "node:assert/strict";
import { test } from "node:test";
import { getInvalidReason, nextDestination, previousStep, readStep } from "../lib/flow.ts";
import { initialState } from "../lib/split.ts";

test("each step explains why lanjut is blocked", () => {
  assert.equal(getInvalidReason(initialState, 0), "");
  assert.equal(getInvalidReason(initialState, 5), "");
  assert.equal(getInvalidReason(initialState, 1), "Tambah minimal 1 item");
  const priced = { ...initialState, items: [
    { id: "i1", label: "Rice", amount: 35000, quantity: 1, people: [] },
    { id: "i2", label: "Tea", amount: 10000, quantity: 1, people: [] },
    { id: "i3", label: "Draft", amount: 0, quantity: 1, people: [] },
  ] };
  assert.equal(getInvalidReason(priced, 1), "");
  assert.equal(getInvalidReason(priced, 2), "Tambah minimal 2 orang");
  const state = { ...priced, people: [{ id: "fara", name: "Fara" }, { id: "dimas", name: "Dimas" }], payerId: "fara" };
  assert.equal(getInvalidReason(state, 2), "");
  assert.equal(getInvalidReason(state, 3), "2 item belum ada orangnya");
  state.items[0].people = ["fara"];
  assert.equal(getInvalidReason(state, 3), "1 item belum ada orangnya");
  state.items[1].people = ["fara"];
  assert.equal(getInvalidReason(state, 3), "");
  assert.equal(getInvalidReason({ ...state, mode: "even", total: 0 }, 3), "Isi total struk");
  assert.equal(getInvalidReason({ ...state, items: [{ ...state.items[0], quantity: 0 }] }, 3), "Jumlah minimal 1");
  assert.equal(getInvalidReason({ ...priced, items: [{ ...priced.items[0], quantity: 0 }] }, 1), "Jumlah minimal 1");
});

test("transfer can be skipped and old step numbers still open the same screen", () => {
  assert.equal(getInvalidReason(initialState, 5), "");
  assert.equal(getInvalidReason({ ...initialState, destinations: [{ id: "bca", method: "BCA", account: "123" }] }, 5), "Nomor BCA 10 digit");
  assert.equal(getInvalidReason({ ...initialState, destinations: [{ id: "bca", method: "BCA", account: "1234567890" }] }, 5), "");
  assert.equal(readStep("5", "v7"), 5);
  assert.equal(readStep("5", "v6"), 5);
  assert.equal(readStep("1", "v6"), 1);
  assert.equal(readStep("1", "v5"), 5);
  assert.equal(readStep("2", "v5"), 1);
  assert.equal(readStep("6", "v5"), 6);
  assert.equal(readStep("5", "v4"), 6);
  assert.equal(readStep("1", "v4"), 1);
  assert.equal(readStep("0", "legacy"), 2);
  assert.equal(readStep("3", "v3"), 6);
  assert.equal(nextDestination(3), 5);
  assert.equal(nextDestination(5), 6);
  assert.equal(nextDestination(4), 6);
  assert.equal(previousStep(6), 5);
  assert.equal(previousStep(5), 3);
  assert.equal(previousStep(4), 3);
  assert.equal(previousStep(1), 0);
});

test("a multi-quantity item must hand out every unit", () => {
  const people = [{ id: "evan", name: "Evan" }, { id: "fara", name: "Fara" }];
  const base = { ...initialState, payerId: "evan", people, items: [{ id: "tea", label: "ice tea", amount: 12000, quantity: 2, people: ["evan"], units: { evan: 1 } }] };
  assert.equal(getInvalidReason(base, 3), "ice tea: 1 belum dibagi");
  assert.equal(getInvalidReason({ ...base, items: [{ ...base.items[0], people: ["evan", "fara"], units: { evan: 2, fara: 1 } }] }, 3), "ice tea: 1 kelebihan");
  assert.equal(getInvalidReason({ ...base, items: [{ ...base.items[0], people: ["evan", "fara"], units: { evan: 1, fara: 1 } }] }, 3), "");
});
