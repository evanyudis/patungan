import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";
import { craftSource } from "../lib/generated/craft-source.ts";

test("all five copyable entries contain current real source and compile without private imports", async () => {
  assert.equal(Object.keys(craftSource).length, 5);
  for (const [slug, source] of Object.entries(craftSource)) {
    const real = await readFile(new URL(`../components/craft/${slug}.tsx`, import.meta.url), "utf8");
    const body = real.replace(/^"use client";\s*/u, "").replace(/^import \{ [^}]+ \} from "[^"]+";\n/gmu, "");
    assert(source.includes(body), `${slug}: stale copy`);
    assert(!/from "[@.]/u.test(source), `${slug}: app-specific import`);
    const result = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX }, reportDiagnostics: true });
    assert.equal(result.diagnostics?.length ?? 0, 0, `${slug}: invalid TSX`);
    assert(source.includes("Companion CSS"));
  }
  assert(craftSource["lunas-tear-row"].includes("export function PaidButton("));
  assert(craftSource["lunas-tear-row"].includes("export function RollingNumber("));
});
