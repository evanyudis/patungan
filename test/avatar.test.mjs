import assert from "node:assert/strict";
import { test } from "node:test";
import { identityMap, identityPalette } from "../lib/avatar.ts";

function luminance(oklch) {
  const match = oklch.match(/oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)/);
  const L = Number(match[1]);
  const C = Number(match[2]);
  const H = Number(match[3]) * Math.PI / 180;
  const a = C * Math.cos(H);
  const b = C * Math.sin(H);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const red = Math.min(1, Math.max(0, 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s));
  const green = Math.min(1, Math.max(0, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s));
  const blue = Math.min(1, Math.max(0, -0.0041960362 * l - 0.7034186147 * m + 1.707614701 * s));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(a, b) {
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

test("a bill keeps a distinct identity color until the palette runs out", () => {
  const people = ["a", "b", "c", "d", "e", "f", "g", "h"].map((id) => ({ id }));
  const colors = [...identityMap(people).values()];
  assert.equal(new Set(colors.map((color) => color.bg)).size, 8);
  const withNinth = [...identityMap([...people, { id: "i" }]).values()];
  assert.equal(new Set(withNinth.map((color) => color.bg)).size, 8);
  assert.equal(identityMap(people).get("a")?.bg, identityMap(people).get("a")?.bg);
});

test("identity text clears 4.5:1 on its avatar and the neutral accent clears it on white", () => {
  for (const color of identityPalette) {
    assert.ok(contrast(luminance(color.ink), luminance(color.bg)) >= 4.5, color.bg);
    assert.ok(contrast(1, luminance(color.ink)) >= 4.5, color.ink);
  }
  assert.ok(contrast(1, luminance("oklch(0.18 0.008 254)")) >= 4.5);
  assert.ok(contrast(luminance("oklch(0.47 0.008 254)"), 1) >= 4.5);
});
