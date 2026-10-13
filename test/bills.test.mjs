import assert from "node:assert/strict";
import { test } from "node:test";
import { billStatus, flowVersion, hasBillContent, loadBills, migrateBill, ongoingBill, recentBills, upsertBill } from "../lib/bills.ts";
import { decodeState, encodeState, initialState } from "../lib/split.ts";

function record(id, status, updatedAt, patch) {
  return { id, status, step: status === "complete" ? 5 : 1, updatedAt, state: { ...initialState, ...patch } };
}

test("upsert keeps every other bill and the card is the latest draft", () => {
  const older = record("a", "draft", "2026-10-01T00:00:00.000Z", { merchant: "Lama", items: [{ id: "i", label: "Nasi", amount: 1000, quantity: 1, people: [] }] });
  const newer = record("b", "draft", "2026-10-02T00:00:00.000Z", { merchant: "Baru", items: [{ id: "j", label: "Teh", amount: 2000, quantity: 1, people: [] }] });
  const done = record("c", "complete", "2026-10-03T00:00:00.000Z", { merchant: "Selesai", printedAt: "2026-10-03T00:00:00.000Z", items: [{ id: "k", label: "Kopi", amount: 3000, quantity: 1, people: [] }] });
  const extra = [1, 2, 3, 4].map((day) => record(`d${day}`, "complete", `2026-09-0${day}T00:00:00.000Z`, { merchant: `Lama ${day}`, printedAt: `2026-09-0${day}T00:00:00.000Z`, items: [{ id: `x${day}`, label: "Roti", amount: 1000, quantity: 1, people: [] }] }));
  const bills = extra.reduce((list, bill) => upsertBill(list, bill), upsertBill(upsertBill(upsertBill([], older), newer), done));
  assert.equal(ongoingBill(bills)?.id, "b");
  const recent = recentBills(bills);
  assert.equal(recent.length, 5);
  assert.equal(recent.some((bill) => bill.id === "b"), false);
  assert.equal(recent[0].id, "c");
  assert.equal(bills.some((bill) => bill.id === "a"), true);
});

test("an empty draft is not the home card and a legacy blob migrates once", () => {
  assert.equal(ongoingBill([record("e", "draft", "2026-10-04T00:00:00.000Z", {})]), null);
  assert.equal(hasBillContent(initialState), false);
  const legacy = decodeState(encodeState({ ...initialState, merchant: "Warung", items: [{ id: "i", label: "Nasi", amount: 1000, quantity: 1, people: [] }] }));
  const loaded = loadBills("not-json", legacy);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].id, "legacy");
  assert.equal(loaded[0].status, "draft");
  assert.equal(loaded[0].state.merchant, "Warung");
  assert.equal(loaded[0].step, 1);
  assert.equal(loaded[0].flow, flowVersion);
  const printed = loadBills(null, { ...legacy, printedAt: "2026-10-12T00:00:00.000Z" });
  assert.equal(printed[0].step, 6);
  assert.equal(billStatus(initialState), "draft");
  assert.equal(billStatus({ ...initialState, printedAt: "2026-10-12T00:00:00.000Z" }), "complete");
});

test("stored bills land on the same screen after transfer moves before the receipt", () => {
  const old = { id: "old", status: "complete", step: 5, updatedAt: "2026-10-01T00:00:00.000Z", state: { ...initialState, merchant: "Lama", printedAt: "2026-10-01T00:00:00.000Z" } };
  const once = migrateBill(old);
  assert.equal(once.step, 6);
  assert.equal(once.flow, flowVersion);
  assert.equal(migrateBill(once).step, 6);
  assert.equal(migrateBill({ ...old, status: "draft", step: 1 }).step, 1);
  assert.equal(migrateBill({ ...old, step: 0 }).step, 0);
  const flow2 = { ...old, flow: 2, status: "draft", step: 1 };
  assert.equal(migrateBill(flow2).step, 5);
  assert.equal(migrateBill(migrateBill(flow2)).step, 5);
  assert.equal(migrateBill({ ...flow2, step: 2 }).step, 1);
  assert.equal(migrateBill({ ...flow2, step: 6, status: "complete" }).step, 6);
  const loaded = loadBills(JSON.stringify([old]), null);
  assert.equal(loaded[0].step, 6);
  assert.equal(loadBills(JSON.stringify(loaded), null)[0].step, 6);
});
