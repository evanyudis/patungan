import assert from "node:assert/strict";
import { test } from "node:test";
import { getInvalidReason, readStep } from "../lib/flow.ts";
import { initialState } from "../lib/split.ts";

test("each step explains why lanjut is blocked", () => {
  assert.equal(getInvalidReason(initialState, 0), "");
  assert.equal(getInvalidReason(initialState, 1), "");
  assert.equal(getInvalidReason(initialState, 2), "Tambah minimal 1 item");
  const priced = { ...initialState, items: [
    { id: "i1", label: "Rice", amount: 35000, quantity: 1, people: [] },
    { id: "i2", label: "Tea", amount: 10000, quantity: 1, people: [] },
    { id: "i3", label: "Draft", amount: 0, quantity: 1, people: [] },
  ] };
  assert.equal(getInvalidReason(priced, 2), "");
  assert.equal(getInvalidReason(priced, 3), "Tambah minimal 2 orang");
  const state = { ...priced, people: [{ id: "fara", name: "Fara" }, { id: "dimas", name: "Dimas" }], payerId: "fara" };
  assert.equal(getInvalidReason(state, 3), "");
  assert.equal(getInvalidReason(state, 4), "2 item belum ada orangnya");
  state.items[0].people = ["fara"];
  assert.equal(getInvalidReason(state, 4), "1 item belum ada orangnya");
  state.items[1].people = ["fara"];
  assert.equal(getInvalidReason(state, 4), "");
  assert.equal(getInvalidReason({ ...state, mode: "even", total: 0 }, 4), "Isi total struk");
  assert.equal(getInvalidReason({ ...state, items: [{ ...state.items[0], quantity: 0 }] }, 4), "Jumlah minimal 1");
  assert.equal(getInvalidReason({ ...priced, items: [{ ...priced.items[0], quantity: 0 }] }, 2), "Jumlah minimal 1");
});

test("penagih can be skipped and old step numbers still open the same screen", () => {
  assert.equal(getInvalidReason(initialState, 1), "");
  assert.equal(getInvalidReason({ ...initialState, collectorName: "Raka" }, 1), "");
  assert.equal(getInvalidReason({ ...initialState, destinations: [{ id: "bca", method: "bca", account: "123" }] }, 1), "Nomor BCA 10 digit");
  assert.equal(readStep("1", "v5"), 1);
  assert.equal(readStep("5", "v4"), 6);
  assert.equal(readStep("1", "v4"), 2);
  assert.equal(readStep("0", "legacy"), 3);
  assert.equal(readStep("3", "v3"), 6);
});
