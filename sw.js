/* Road Ready service worker — offline-first cache with deterministic versioning.
 *
 * Cache name strategy: the VERSION below is GENERATED from a content hash of
 * every precached shell file by scripts/update-sw.mjs (wired into `npm test`
 * and CI). Any changed byte in any shell asset produces a new cache name, so a
 * deployed update can never leave users serving an old shell from a cache that
 * a human forgot to bump. Do not edit VERSION by hand.
 *
 * Update flow: a newly installed worker waits (browser default). The page
 * sends it "skip-waiting", it activates, deletes every older Road Ready cache, claims
 * clients, and the page shows a "Reload" toast. Mixed old/new asset versions
 * are avoided by rebuilding the whole cache per version and deleting the rest,
 * and by serving precached shell files only from their own version's cache:
 * a running worker never writes a newer deploy's file into its older cache.
 *
 * API responses can contain signed-in account details and the user's synced
 * backup. They must always go directly to the network and must never enter
 * Cache Storage, where a later account in the same browser could read a
 * previous account's response.
 */
"use strict";

// scripts/update-sw.mjs rewrites the line below — do not edit by hand.
const VERSION = "v.9c50238129b4";
const CACHE = `roadready-${VERSION}`;
const SHELL = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "icon.svg",
  "icon-maskable.svg",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable.png",
  "css/styles.css",
  "js/boot-error.js",
  "js/first-paint.js",
  "js/core.js",
  "js/mastery.js",
  "js/explain.js",
  "js/evidence.js",
  "js/coach.js",
  "js/concept-map-ui.js",
  "js/format.js",
  "js/jurisdictions.js",
  "js/packs/uk.js",
  "js/state-packs.js",
  "js/exam-blueprints.js",
  "js/icons.js",
  "js/questions.js",
  "js/concepts.js",
  "js/signs.js",
  "js/account.js",
  "js/account-ui.js",
  "js/practical-ui.js",
  "js/study-ui.js",
  "js/flashcards-ui.js",
  "js/review-ui.js",
  "js/results-ui.js",
  "js/home-ui.js",
  "js/quiz-ui.js",
  "js/commute-ui.js",
  "js/stats-ui.js",
  "js/hazard-scenarios.js",
  "js/hazard-ui.js",
  "css/hazard.css",
  "js/guide.js",
  "css/sources.css",
  "js/sources.js",
  "js/sources-ui.js",
  "js/app.js",
];
const SHELL_URLS = new Set(SHELL.map((path) => new URL(path, location.href).href));

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL))
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      // Only this app's caches are ours to delete. A shared origin can host
      // other PWAs; wiping their offline data on our update would be a bug.
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("roadready-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// The page asks a freshly installed worker to take over right away, instead of
// leaving users on the old controller until every tab happens to close.
self.addEventListener("message", (e) => {
  if (e.data === "skip-waiting") self.skipWaiting();
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // API responses can contain signed-in account details and the user's full
  // synced backup. They must always go directly to the network and must never
  // enter Cache Storage, where a later account in the same browser could read
  // a previous account's response.
  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return;

  // Navigations: try network, fall back to cached shell (works offline). Only
  // successful pages are kept, keyed without the query string so one-off URLs
  // such as /?signin=ok neither pile up nor shadow the shell.
  if (req.mode === "navigate") {
    const key = url.origin + url.pathname;
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(key, copy));
          }
          return res;
        })
        .catch(() => caches.match(key).then((hit) => hit || caches.match("index.html")))
    );
    return;
  }

  // Precached shell files: this version's cache only. A deploy reaches users
  // as a new worker with a new cache, never one file at a time.
  if (SHELL_URLS.has(url.href)) {
    e.respondWith(caches.open(CACHE).then((c) => c.match(req)).then((hit) => hit || fetch(req)));
    return;
  }

  // Other assets: stale-while-revalidate.
  e.respondWith(
    caches.match(req).then((hit) => {
      const refresh = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || refresh;
    })
  );
});
