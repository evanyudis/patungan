import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

test("offline shell includes scripts, styles and fonts, and shared URLs reuse cached pages", async () => {
  const handlers = {};
  const entries = new Map();
  const added = [];
  const cache = {
    async addAll(paths) {
      added.push(...paths);
      for (const path of paths) entries.set(path, new Response('<script src="/_next/static/app.js"></script><link href="/_next/static/app.css"><link href="/_next/static/inter.woff2">'));
    },
    async match(key) { return entries.get(key)?.clone(); },
    async put(key, response) { entries.set(key, response); },
  };
  runInNewContext(await readFile(new URL("../public/sw.js", import.meta.url), "utf8"), {
    self: { location: { origin: "https://patungan.test" }, addEventListener: (name, handler) => { handlers[name] = handler; }, skipWaiting: async () => {}, clients: { claim: async () => {} } },
    caches: { open: async () => cache }, URL, Response,
    fetch: async () => { throw new Error("Offline"); },
  });
  let install;
  handlers.install({ waitUntil: (promise) => { install = promise; } });
  await install;
  assert(added.includes("/_next/static/app.js"));
  assert(added.includes("/_next/static/app.css"));
  assert(added.includes("/_next/static/inter.woff2"));
  assert(!added.includes("/craft/lunas-stamp"));
  let response;
  handlers.fetch({ request: { method: "GET", mode: "navigate", url: "https://patungan.test/?s=old-bill&step=3" }, respondWith: (promise) => { response = promise; } });
  assert.equal((await response).status, 200);
});
