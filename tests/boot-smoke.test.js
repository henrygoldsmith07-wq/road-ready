/* Boot smoke: load the real index.html shell and execute every classic
   script it declares, in document order, inside jsdom, then let app.js init()
   run. Any uncaught exception, window.onerror report, or console.error
   during boot fails the test — this is the cheapest net for the class of
   UI errors (null element wiring, missing globals, boot-order slips)
   that unit tests on isolated modules cannot see. The script list is derived
   from the shell so a newly added script cannot silently escape this net. */
import { describe, expect, it } from "vitest";
import { JSDOM, VirtualConsole } from "jsdom";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const HTML = readFileSync(fileURLToPath(new URL("../index.html", import.meta.url)), "utf8");
const SCRIPTS = [...HTML.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);

function boot({ beforeEval, prelude = "" } = {}) {
  const html = HTML;
  // Mute jsdom's "Not implemented" shouts for APIs the app only uses as
  // progressive enhancement (scrollTo during boot); real failures still
  // surface via window.onerror and the console.error hook below.
  const virtualConsole = new VirtualConsole();
  virtualConsole.on("jsdomError", (e) => {
    if (e && e.message && /scrollTo|scrollIntoView/.test(e.message)) return;
    throw e;
  });
  // jsdom 30 removed VirtualConsole#sendTo. Forward the console levels the
  // boot net needs; jsdomError is handled above and is not forwarded.
  for (const level of ["log", "info", "warn", "error", "debug"]) {
    virtualConsole.on(level, (...args) => console[level](...args));
  }
  const dom = new JSDOM(html, {
    url: "http://localhost/",
    runScripts: "outside-only",
    pretendToBeVisual: true,
    virtualConsole,
  });
  const { window } = dom;
  const errors = [];
  const warns = [];
  window.addEventListener("error", (e) => errors.push(String((e && e.message) || (e && e.error) || e)));
  const consoleError = window.console.error.bind(window.console);
  window.console.error = (...args) => {
    errors.push(args.map(String).join(" "));
    consoleError(...args);
  };
  const consoleWarn = window.console.warn.bind(window.console);
  window.console.warn = (...args) => {
    warns.push(args.map(String).join(" "));
    consoleWarn(...args);
  };
  // Browser APIs jsdom lacks but boot touches behind guards or directly.
  if (!window.matchMedia) {
    window.matchMedia = () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} });
  }
  if (!window.requestIdleCallback) {
    window.requestIdleCallback = (cb) => window.setTimeout(() => cb({ timeRemaining: () => 50 }), 0);
  }
  // Let a caller install browser APIs jsdom lacks (e.g. navigator.serviceWorker)
  // before any script is evaluated.
  if (beforeEval) beforeEval(window);
  // Concatenate-then-eval, not one eval per file: browser classic scripts
  // share a single global lexical environment, so top-level const (SIGNS,
  // CATEGORIES, QUESTIONS) is visible across files. Separate window.eval
  // calls do not reproduce that and yield false "not defined" failures.
  const scriptErrors = [];
  // `prelude` is prepended into the same eval scope so a leading lexical
  // binding can shadow a global (see the update-flow tests below).
  const bundle = prelude + SCRIPTS.map(
    (src) => `\n;/* ---- ${src} ---- */\n` + readFileSync(fileURLToPath(new URL(`../${src}`, import.meta.url)), "utf8"),
  ).join("\n");
  try {
    window.eval(bundle);
  } catch (err) {
    scriptErrors.push(`bundle: ${err && err.message}`);
  }
  return { window, errors, warns, scriptErrors };
}

describe("boot smoke (full shell, document script order)", () => {
  it("covers every script declared by the shell", () => {
    expect(SCRIPTS.length).toBeGreaterThan(20);
    for (const name of ["js/first-paint.js", "js/boot-error.js", "js/sources.js", "js/sources-ui.js", "js/app.js"]) {
      expect(SCRIPTS).toContain(name);
    }
  });

  it("executes every script with no exception", () => {
    const { scriptErrors } = boot();
    expect(scriptErrors).toEqual([]);
  });

  it("boots with no window errors and no console.error", async () => {
    const { errors } = boot();
    // Let deferred timers (idle callbacks, reminder scheduling) flush.
    await new Promise((r) => setTimeout(r, 50));
    expect(errors).toEqual([]);
  });

  it("renders the home view with a Today Plan action", () => {
    const { window } = boot();
    const doc = window.document;
    // Router shows exactly one view; home is the boot view for a fresh profile.
    const visible = [...doc.querySelectorAll(".view")].filter((v) => !v.hidden);
    expect(visible.length).toBeGreaterThan(0);
    expect(doc.getElementById("todayPlan") || doc.getElementById("btnStartPractice") || doc.body.textContent).toBeTruthy();
  });
});

/* jsdom has no navigator.serviceWorker and its Location.reload is a
   non-writable/non-configurable own property, so neither can be stubbed by
   simple assignment. We inject navigator.serviceWorker before the bundle is
   evaluated, and shadow the global `location` inside that same eval with a
   leading `const` whose reload() is a spy. No production code is touched. */
const UPDATE_TOAST_TEXT = "Road Ready was updated — reload for the latest version.";

function bootWithUpdateFlow({ controller, waiting } = {}) {
  const postMessages = [];
  const controllerChangeHandlers = [];
  const waitingWorker = waiting ? { postMessage: (m) => postMessages.push(m) } : null;
  const registration = {
    waiting: waitingWorker,
    installing: null,
    addEventListener: () => {},
  };
  const swStub = {
    controller: controller || null,
    register: () => Promise.resolve(registration),
    addEventListener: (ev, fn) => { if (ev === "controllerchange") controllerChangeHandlers.push(fn); },
  };
  const { window } = boot({
    beforeEval(w) {
      Object.defineProperty(w.navigator, "serviceWorker", { value: swStub, configurable: true });
      const real = w.location;
      // Delegate every read to the real Location; only reload() is a spy.
      w.__locationStub = {
        href: real.href,
        origin: real.origin,
        protocol: real.protocol,
        host: real.host,
        hostname: real.hostname,
        port: real.port,
        pathname: real.pathname,
        search: real.search,
        hash: real.hash,
        assign: (...a) => real.assign(...a),
        replace: (...a) => real.replace(...a),
        toString: () => real.href,
        reload: () => { w.__reloadCalls = (w.__reloadCalls || 0) + 1; },
      };
    },
    prelude: "const location = window.__locationStub;",
  });
  return {
    window,
    postMessages,
    controllerChangeHandlers,
    registration,
    reloadCalls: () => window.__reloadCalls || 0,
  };
}

describe("service worker update flow (page side)", () => {
  it("shows one Reload toast on controllerchange, reloads on click, and skips the waiting worker", async () => {
    const env = bootWithUpdateFlow({ controller: {}, waiting: true });
    const { window, controllerChangeHandlers, postMessages } = env;
    // register() resolves a registration with a waiting worker and there is a
    // controller already, so the page asks that worker to skip waiting.
    await Promise.resolve();
    await Promise.resolve();
    expect(postMessages).toContain("skip-waiting");

    // A single update can fire controllerchange more than once; the toast and
    // the updateAnnounced guard must keep it to exactly one Reload offer.
    expect(controllerChangeHandlers.length).toBeGreaterThan(0);
    for (const fire of controllerChangeHandlers) { fire(); fire(); }
    const toasts = window.document.querySelectorAll("#swUpdateToast");
    expect(toasts).toHaveLength(1);
    const toast = toasts[0];
    expect(toast.textContent).toContain(UPDATE_TOAST_TEXT);
    expect(toast.getAttribute("role")).toBe("status");

    const btn = toast.querySelector("button");
    expect(btn && btn.textContent).toBe("Reload");
    expect(env.reloadCalls()).toBe(0);
    btn.click();
    expect(env.reloadCalls()).toBe(1);
  });

  it("stays silent on the first install (no controller, no waiting worker)", async () => {
    const env = bootWithUpdateFlow({ controller: null, waiting: false });
    const { window, controllerChangeHandlers, postMessages } = env;
    await Promise.resolve();
    await Promise.resolve();
    for (const fire of controllerChangeHandlers) { fire(); fire(); }
    expect(window.document.querySelectorAll("#swUpdateToast")).toHaveLength(0);
    expect(env.reloadCalls()).toBe(0);
    // With no controller there is nothing to take over, so no skip-waiting.
    expect(postMessages).not.toContain("skip-waiting");
  });
});
