import assert from "node:assert/strict";
import { test } from "node:test";
import { getInvalidReason } from "../lib/flow.ts";
import { initialState } from "../lib/split.ts";

test("each step explains why lanjut is blocked", () => {
  assert.equal(getInvalidReason(initialState, 0), "");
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
