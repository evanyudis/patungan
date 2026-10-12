import assert from "node:assert/strict";
import { test } from "node:test";
import { getInvalidReason } from "../lib/flow.ts";
import { initialState } from "../lib/split.ts";

test("continue explains empty participants and counts priced unassigned items", () => {
  assert.equal(getInvalidReason(initialState, 0), "Tambah nama dulu");
  const state = { ...initialState, people: [{ id: "fara", name: "Fara" }], payerId: "fara", items: [
    { id: "i1", label: "Rice", amount: 35000, quantity: 1, people: [] },
    { id: "i2", label: "Tea", amount: 10000, quantity: 1, people: [] },
    { id: "i3", label: "Draft", amount: 0, quantity: 1, people: [] },
  ] };
  assert.equal(getInvalidReason(state, 1), "2 item belum ada orangnya");
  state.items[0].people = ["fara"];
  assert.equal(getInvalidReason(state, 1), "1 item belum ada orangnya");
  state.items[1].people = ["fara"];
  assert.equal(getInvalidReason(state, 1), "");
  assert.equal(getInvalidReason({ ...state, mode: "even", total: 0 }, 1), "Isi total struk");
  assert.equal(getInvalidReason({ ...state, items: [{ ...state.items[0], quantity: 0 }] }, 1), "Jumlah minimal 1");
});
