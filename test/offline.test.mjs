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

test("activation deletes older caches and a cached reader works offline", async () => {
  const handlers = {};
  const entries = new Map();
  const deleted = [];
  const cache = {
    async addAll() {},
    async match(key) { return entries.get(key)?.clone(); },
    async put(key, response) { entries.set(key, response); },
  };
  runInNewContext(await readFile(new URL("../public/sw.js", import.meta.url), "utf8"), {
    self: { location: { origin: "https://patungan.test" }, addEventListener: (name, handler) => { handlers[name] = handler; }, skipWaiting: async () => {}, clients: { claim: async () => {} } },
    caches: { open: async () => cache, keys: async () => ["patungan-v3-print", "patungan-v7", "patungan-v8", "patungan-v9"], delete: async (key) => { deleted.push(key); return true; } },
    URL, Response,
    fetch: async () => { throw new Error("Offline"); },
  });
  let activate;
  handlers.activate({ waitUntil: (promise) => { activate = promise; } });
  await activate;
  assert.deepEqual(deleted, ["patungan-v3-print", "patungan-v7", "patungan-v8"]);
  entries.set("/tesseract/ind.traineddata.gz", new Response("traineddata"));
  let response;
  handlers.fetch({ request: { method: "GET", mode: "cors", url: "https://patungan.test/tesseract/ind.traineddata.gz" }, respondWith: (promise) => { response = promise; }, waitUntil() {} });
  assert.equal(await (await response).text(), "traineddata");
});
