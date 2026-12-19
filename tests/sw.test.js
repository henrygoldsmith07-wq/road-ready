/* Service-worker contract tests: precache list, old-cache cleanup,
   offline navigation fallback — driven through a stubbed SW environment. */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { setTimeout as tick } from "node:timers/promises";

const SRC = readFileSync(fileURLToPath(new URL("../sw.js", import.meta.url)), "utf8");
const LOCATION = { origin: "https://road.ready", href: "https://road.ready/sw.js" };

// A small in-memory stand-in for Cache Storage. Entries are keyed by fully
// resolved URLs — the same way a real service worker resolves addAll/put
// requests against its own base URL — and match() only ever returns a response
// that was actually stored. There are deliberately no shortcut hits for
// "index.html" or the origin: the offline fallback must come from the SHELL
// that install() precaches, otherwise these tests would pass vacuously.
function loadSW(fetchImpl = async () => { throw new Error("offline"); }, source = SRC) {
  const listeners = {};
  let skipWaitingCalled = false;
  let claimCalls = 0;
  const selfObj = {
    addEventListener: (ev, fn) => { (listeners[ev] ||= []).push(fn); },
    skipWaiting: async () => { skipWaitingCalled = true; },
    clients: { claim: async () => { claimCalls += 1; } },
  };
  const created = [];
  const deleted = [];
  const stores = {};

  // Accept a Request-like object or a (possibly relative) string, exactly as
  // the Cache API does: relative keys resolve against location.href.
  const normalize = (req) => new URL(typeof req === "string" ? req : req.url, LOCATION.href).href;

  const cachesApi = {
    open: async (name) => (stores[name] ||= {
      name,
      entries: new Map(),
      // added/puts are diagnostic records kept for the assertions below;
      // entries is the authoritative store that match() reads from.
      added: [],
      puts: [],
      addAll: async (urls) => {
        for (const u of urls) {
          stores[name].added.push(u);
          stores[name].entries.set(normalize(u), { ok: true });
        }
      },
      match: async (req) => stores[name].entries.get(normalize(req)),
      put: async (req, res) => {
        const key = normalize(req);
        stores[name].puts.push({ url: key });
        stores[name].entries.set(key, res);
      },
    }),
    keys: async () => Object.keys(stores),
    delete: async (name) => {
      const existed = Object.prototype.hasOwnProperty.call(stores, name);
      if (existed) {
        delete stores[name];
        deleted.push(name);
      }
      return existed;
    },
    match: async (req) => {
      const key = normalize(req);
      for (const st of Object.values(stores)) {
        if (st.entries && st.entries.has(key)) return st.entries.get(key);
      }
      return undefined;
    },
  };
  const fn = new Function("self", "caches", "location", "fetch", "URL", source);
  fn(selfObj, cachesApi, LOCATION, fetchImpl, URL);
  const dispatch = async (event, payload = {}) => {
    for (const fn of listeners[event] || []) await fn({ waitUntil: (p) => p, respondWith: (p) => p, ...payload });
  };
  return { listeners, stores, created, deleted, dispatch, cachesApi, get claimCalls() { return claimCalls; }, get skipWaitingCalled() { return skipWaitingCalled; } };
}

describe("service worker", () => {
  it("precaches the full app shell including core data files", async () => {
    const sw = loadSW();
    await sw.dispatch("install");
    const cacheName = Object.keys(sw.stores).find((n) => n.startsWith("roadready-"));
    expect(cacheName).toBeTruthy();
    const shell = Object.values(sw.stores)[0].added;
    for (const required of ["index.html", "js/core.js", "js/state-packs.js", "js/exam-blueprints.js", "js/questions.js", "js/signs.js", "js/account.js", "js/account-ui.js", "js/guide.js", "js/app.js", "css/styles.css"]) {
      expect(shell.some((u) => u.includes(required)), required).toBe(true);
    }
  });

  it("activate deletes only stale Road Ready caches, spares foreign caches, and claims clients", async () => {
    const sw = loadSW();
    sw.stores["roadready-OLD"] = { added: [], puts: [], match: async () => undefined, put: async () => {} };
    // A different app on the same origin owns this cache; our update must not
    // wipe another PWA's offline data.
    sw.stores["other-app-v1"] = { added: [], puts: [], match: async () => undefined, put: async () => {} };
    await sw.dispatch("activate");
    // claim() runs in a later .then() of activate's waitUntil chain than the
    // deletes, so let all queued microtasks settle before asserting.
    await tick(0);
    // Our stale version is deleted...
    expect(sw.deleted).toContain("roadready-OLD");
    expect(sw.stores["roadready-OLD"]).toBeUndefined();
    // ...but the foreign cache survives untouched...
    expect(sw.deleted).not.toContain("other-app-v1");
    expect(sw.stores["other-app-v1"]).toBeTruthy();
    // ...and the new worker takes over the page.
    expect(sw.claimCalls).toBe(1);
  });

  it("offline navigation falls back to the precached shell", async () => {
    const sw = loadSW();
    // install() precaches index.html via addAll; no manual seeding, so the
    // hit below can only come from the real SHELL list.
    await sw.dispatch("install");
    let responded;
    const eventPayload = {
      request: { method: "GET", mode: "navigate", url: "https://road.ready/practice" },
      respondWith: (p) => { responded = p; },
    };
    // network is down (loadSW wired fetch to throw)
    await sw.dispatch("fetch", eventPayload);
    const res = await responded;
    expect(res).toBeTruthy(); // fell back to cache instead of throwing
  });

  it("offline fallback fails when index.html is missing from the SHELL", async () => {
    // Simulate dropping index.html from the precache list in memory, without
    // editing sw.js: only that SHELL entry disappears; the fallback code stays.
    const withoutIndex = SRC.replace(/^[ \t]*"index\.html",[ \t]*\r?$/m, "");
    expect(withoutIndex).not.toBe(SRC); // the SHELL entry really was removed

    const sw = loadSW(undefined, withoutIndex);
    await sw.dispatch("install");
    const entries = sw.stores[Object.keys(sw.stores)[0]].entries;
    expect([...entries.keys()]).not.toContain("https://road.ready/index.html");

    let responded = "unset";
    await sw.dispatch("fetch", {
      request: { method: "GET", mode: "navigate", url: "https://road.ready/practice" },
      respondWith: (p) => { responded = p; },
    });
    // No precached shell means caches.match("index.html") misses and the
    // offline navigation cannot be answered — proving the stub is not
    // fabricating a hit.
    expect(await responded).toBeFalsy();
  });

  it("never touches cross-origin requests", async () => {
    const sw = loadSW();
    let responded = "unset";
    await sw.dispatch("fetch", {
      request: { method: "GET", url: "https://cdn.example.com/x.js" },
      respondWith: (p) => { responded = p; },
    });
    expect(responded).toBe("unset"); // handler returned without responding
  });

  it("never intercepts or caches authenticated API GETs", async () => {
    const sw = loadSW();
    await sw.dispatch("install");
    let responded = "unset";
    await sw.dispatch("fetch", {
      request: { method: "GET", url: "https://road.ready/api/sync" },
      respondWith: (p) => { responded = p; },
    });
    expect(responded).toBe("unset");
    const allPuts = Object.values(sw.stores).flatMap((store) => store.puts || []);
    expect(allPuts.some((entry) => entry.url.includes("/api/"))).toBe(false);
  });

  it("caches only successful navigations, keyed without the query string", async () => {
    const network = { "https://road.ready/?signin=ok": { ok: true, clone() { return this; } }, "https://road.ready/missing": { ok: false, status: 404, clone() { return this; } } };
    const sw = loadSW(async (req) => network[req.url]);
    await sw.dispatch("install");
    for (const url of Object.keys(network)) {
      let responded;
      await sw.dispatch("fetch", { request: { method: "GET", mode: "navigate", url }, respondWith: (p) => { responded = p; } });
      await responded;
    }
    await tick(0); // let the fire-and-forget cache writes land
    const puts = Object.values(sw.stores).flatMap((store) => store.puts.map((e) => e.url));
    expect(puts).toContain("https://road.ready/");
    expect(puts.some((u) => u.includes("?"))).toBe(false);
    expect(puts.some((u) => u.includes("missing"))).toBe(false);
  });

  it("serves precached shell files from cache without refreshing them from the network", async () => {
    let fetched = 0;
    const sw = loadSW(async () => { fetched++; return { ok: true, clone() { return this; } }; });
    await sw.dispatch("install");
    const cache = await sw.cachesApi.open(Object.keys(sw.stores)[0]);
    await cache.put("https://road.ready/js/app.js", { ok: true });
    let responded;
    await sw.dispatch("fetch", { request: { method: "GET", url: "https://road.ready/js/app.js" }, respondWith: (p) => { responded = p; } });
    expect(await responded).toBeTruthy();
    expect(fetched).toBe(0);
  });

  it("acts on a skip-waiting message by calling skipWaiting", async () => {
    const sw = loadSW();
    await sw.dispatch("message", { data: "skip-waiting" });
    expect(sw.skipWaitingCalled).toBe(true);
  });

  it("ignores unknown postMessage payloads", async () => {
    const sw = loadSW();
    await sw.dispatch("message", { data: "something-else" });
    expect(sw.skipWaitingCalled).toBe(false);
  });

  it("VERSION follows the content hash of the shell (no stale-cache deploys)", async () => {
    // Regenerate what the shell's current bytes would produce and require the
    // checked-in VERSION to match it exactly. Spawning a child node process is
    // far slower than any in-process assertion, and CI runners are routinely
    // slower still, so this test gets an explicit budget rather than relying on
    // vitest's 5s default. The assertion itself is unchanged: a stale VERSION
    // still fails, because update-sw.mjs --check exits non-zero.
    const { execFileSync } = await import("node:child_process");
    execFileSync(process.execPath, ["scripts/update-sw.mjs", "--check"], {
      cwd: fileURLToPath(new URL("..", import.meta.url)),
      timeout: 60_000,
    });
  }, 60_000);

  it("cache name derives from the generated VERSION", async () => {
    const version = SRC.match(/^const VERSION = "([^"]*)";$/m);
    expect(version).toBeTruthy();
    expect(version[1]).toMatch(/^v\.[0-9a-f]{12}$/);
    const sw = loadSW();
    await sw.dispatch("install");
    expect(Object.keys(sw.stores)).toContain(`roadready-${version[1]}`);
  });
});
