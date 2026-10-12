import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeState, encodeState, initialState } from "../lib/split.ts";
import { destinationError, groupAccount, loadLastDestinations, normalizePhone, phoneError, rekeningError } from "../lib/transfer.ts";

test("phone numbers become 08 and stay 10 to 13 digits", () => {
  assert.equal(normalizePhone("+62 812-3456-7890"), "081234567890");
  assert.equal(normalizePhone("6281234567890"), "081234567890");
  assert.equal(normalizePhone("0812 3456 7890"), "081234567890");
  assert.equal(normalizePhone("81234567890"), "081234567890");
  assert.equal(phoneError(""), "Isi nomor HP");
  assert.equal(phoneError("08123"), "Nomor HP harus 10–13 digit dan diawali 08");
  assert.equal(phoneError("07123456789"), "Nomor HP harus 10–13 digit dan diawali 08");
  assert.equal(phoneError("081234567890123"), "Nomor HP harus 10–13 digit dan diawali 08");
  assert.equal(phoneError("0812345678"), "");
  assert.equal(phoneError("+62 812-3456-78901"), "");
  assert.equal(phoneError("0812345678901"), "");
});

test("rekening length follows the bank", () => {
  assert.equal(rekeningError("bca", ""), "Isi nomor rekening");
  assert.equal(rekeningError("bca", "123456789"), "Nomor BCA 10 digit");
  assert.equal(rekeningError("bca", "1234 5678 90"), "");
  assert.equal(rekeningError("mandiri", "1234567890123"), "");
  assert.equal(rekeningError("bri", "123456789012345"), "");
  assert.equal(rekeningError("other-bank", "1234567"), "Nomor rekening 8–16 digit");
  assert.equal(rekeningError("other-bank", "12345678"), "");
  assert.equal(rekeningError("other-bank", "1234567890123456"), "");
  assert.equal(rekeningError("other-bank", "12345678901234567"), "Nomor rekening 8–16 digit");
  assert.equal(groupAccount({ id: "gp", method: "gopay", account: "+6281234567890" }), "0812 3456 7890");
  assert.equal(groupAccount({ id: "bca", method: "bca", account: "1234567890" }), "123 456 7890");
  assert.equal(groupAccount({ id: "mdr", method: "mandiri", account: "1234567890123" }), "123 456 789 0123");
});

test("share links round-trip destinations and still open older payloads", () => {
  const state = {
    ...initialState,
    collectorName: "Raka",
    payerId: "a",
    people: [{ id: "a", name: "A" }],
    items: [{ id: "i", label: "Nasi", amount: 10000, quantity: 1, people: ["a"] }],
    destinations: [
      { id: "bca-1", method: "bca", account: "1234567890", holder: "Raka Putra" },
      { id: "gp-1", method: "gopay", account: "081234567890" },
    ],
  };
  assert.deepEqual(decodeState(encodeState(state)), state);

  const messy = decodeState(encodeState({
    ...initialState,
    destinations: [
      { id: "gp-1", method: "gopay", account: "+62 812-3456-7890", holder: "Bukan bank" },
      { id: "nope", method: "paypal", account: "999" },
      { id: "empty", method: "bca", account: "" },
    ],
  }));
  assert.deepEqual(messy.destinations, [{ id: "gp-1", method: "gopay", account: "081234567890" }]);
  assert.equal(messy.collectorName, undefined);

  const older = { ...initialState, merchant: "Windy's", date: "10/01/2020" };
  const encoded = encodeState(older);
  assert.equal(decodeState(`v4.${encoded.slice(3)}`).destinations, undefined);
  assert.equal(decodeState(`v3.${encoded.slice(3)}`).collectorName, undefined);
  assert.equal(destinationError(state.destinations[0]), "");
  assert.deepEqual(loadLastDestinations(JSON.stringify(state.destinations)), state.destinations);
  assert.deepEqual(loadLastDestinations(JSON.stringify([{ id: "short", method: "bca", account: "123" }])), []);
});
