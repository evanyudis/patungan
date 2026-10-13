import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeState, encodeState, initialState } from "../lib/split.ts";
import { destinationError, destinationLabel, groupAccount, isWalletMethod, loadLastDestinations, rekeningDigits } from "../lib/transfer.ts";

test("numbers stay raw digits and only known e-wallets group like a phone", () => {
  assert.equal(rekeningDigits("+62 812-3456-7890"), "6281234567890");
  assert.equal(rekeningDigits("0812 3456 7890"), "081234567890");
  assert.equal(isWalletMethod("GoPay"), true);
  assert.equal(isWalletMethod("gopay"), true);
  assert.equal(isWalletMethod("Shopee Pay"), true);
  assert.equal(isWalletMethod("BCA"), false);
  assert.equal(isWalletMethod("Jenius"), false);
  assert.equal(groupAccount({ id: "gp", method: "GoPay", account: "081234567890" }), "0812 3456 7890");
  assert.equal(groupAccount({ id: "gp", method: "gopay", account: "6281234567890" }), "6281 2345 6789 0");
  assert.equal(groupAccount({ id: "bca", method: "BCA", account: "1234567890" }), "123 456 7890");
  assert.equal(groupAccount({ id: "jenius", method: "Jenius", account: "1234567890" }), "123 456 7890");
  assert.equal(destinationLabel("bca"), "BCA");
  assert.equal(destinationLabel("Jenius"), "Jenius");
});

test("rekening length follows a known bank and free-text names stay digits", () => {
  assert.equal(destinationError({ id: "1", method: "", account: "123" }), "Isi nama bank");
  assert.equal(destinationError({ id: "1", method: "BCA", account: "" }), "Isi nomor");
  assert.equal(destinationError({ id: "1", method: "BCA", account: "123456789" }), "Nomor BCA 10 digit");
  assert.equal(destinationError({ id: "1", method: "bca", account: "1234 5678 90" }), "");
  assert.equal(destinationError({ id: "1", method: "GoPay", account: "08123" }), "Nomor HP 10–13 digit");
  assert.equal(destinationError({ id: "1", method: "GoPay", account: "081234567890" }), "");
  assert.equal(destinationError({ id: "1", method: "Jenius", account: "1234567890" }), "");
  assert.equal(destinationError({ id: "1", method: "other-bank", account: "1234567" }), "Nomor rekening 8–16 digit");
});

test("share links round-trip free-text destinations and still open older payloads", () => {
  const state = {
    ...initialState,
    payerId: "a",
    people: [{ id: "a", name: "A" }],
    items: [{ id: "i", label: "Nasi", amount: 10000, quantity: 1, people: ["a"] }],
    destinations: [
      { id: "bca-1", method: "BCA", account: "1234567890", holder: "Raka Putra" },
      { id: "gp-1", method: "GoPay", account: "081234567890" },
      { id: "jenius", method: "Jenius", account: "88881234", holder: "Raka" },
    ],
  };
  assert.deepEqual(decodeState(encodeState(state)), state);

  const messy = decodeState(encodeState({
    ...initialState,
    destinations: [
      { id: "gp-1", method: "gopay", account: "+62 812-3456-7890", holder: "Raka" },
      { id: "empty", method: "BCA", account: "" },
      { id: "blank", method: "   ", account: "1234" },
    ],
  }));
  assert.deepEqual(messy.destinations, [{ id: "gp-1", method: "gopay", account: "6281234567890", holder: "Raka" }]);

  const older = { ...initialState, merchant: "Windy's", date: "10/01/2020" };
  const encoded = encodeState(older);
  assert.equal(decodeState(`v5.${encoded.slice(3)}`).destinations, undefined);
  assert.equal(decodeState(`v4.${encoded.slice(3)}`).destinations, undefined);
  assert.equal(destinationError(state.destinations[0]), "");
  assert.deepEqual(loadLastDestinations(JSON.stringify(state.destinations)), state.destinations);
  assert.deepEqual(loadLastDestinations(JSON.stringify([{ id: "short", method: "BCA", account: "123" }])), []);
});
