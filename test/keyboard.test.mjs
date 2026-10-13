import assert from "node:assert/strict";
import { test } from "node:test";
import { keyboardCoversCta } from "../lib/keyboard.ts";

test("the sticky action stays up on a fine pointer and only hides for a real touch keyboard", () => {
  assert.equal(keyboardCoversCta(true, 0), false);
  assert.equal(keyboardCoversCta(true, 320), false);
  assert.equal(keyboardCoversCta(false, 0), false);
  assert.equal(keyboardCoversCta(false, 120), false);
  assert.equal(keyboardCoversCta(false, 121), true);
});
