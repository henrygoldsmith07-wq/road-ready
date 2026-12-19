import { describe, expect, it, vi } from "vitest";
import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SRC = readFileSync(fileURLToPath(new URL("../js/account-ui.js", import.meta.url)), "utf8");

function harness(account, confirmImpl = () => true) {
  const dom = new JSDOM('<div id="accountPanel" hidden><span id="accountActions"></span><p id="accountNote"></p></div>');
  new Function("window", "document", "confirm", SRC)(dom.window, dom.window.document, confirmImpl);
  return {
    ui: dom.window.RoadReadyAccountUI,
    actions: () => dom.window.document.getElementById("accountActions"),
    note: () => dom.window.document.getElementById("accountNote").textContent,
    panel: () => dom.window.document.getElementById("accountPanel"),
  };
}

const tick = () => Promise.resolve();

function baseAccount(overrides = {}) {
  return {
    consumeSignInOutcome: vi.fn(() => null),
    fetchAccount: vi.fn(async () => ({ available: true, user: null })),
    remoteMeta: vi.fn(async () => ({ updatedAt: null, revision: null })),
    startGoogleSignIn: vi.fn(),
    signOut: vi.fn(async () => {}),
    push: vi.fn(async () => ({ status: "ok", updatedAt: null, revision: "1" })),
    pull: vi.fn(async () => ({ status: "empty" })),
    deleteRemote: vi.fn(async () => ({ status: "empty" })),
    deleteAccount: vi.fn(async () => ({ status: "ok" })),
    ...overrides,
  };
}

describe("account UI controller", () => {
  it("keeps account controls optional when signed out", async () => {
    const account = baseAccount();
    const h = harness(account);
    await h.ui.init({ account, getBundle: () => "bundle", parseBundle: vi.fn(), applyState: vi.fn() });
    expect(h.panel().hidden).toBe(false);
    expect(h.actions().textContent).toContain("Sign in with Google");
    expect(h.note()).toContain("fully offline");
  });

  it("uses the conflict revision for a confirmed retry rather than forcing", async () => {
    const push = vi.fn()
      .mockResolvedValueOnce({ status: "conflict", remoteUpdatedAt: "2026-09-26T12:00:00Z", remoteRevision: "8" })
      .mockResolvedValueOnce({ status: "ok", updatedAt: "2026-09-26T12:01:00Z", revision: "9" });
    const account = baseAccount({
      fetchAccount: vi.fn(async () => ({ available: true, user: { email: "person@example.com" } })),
      remoteMeta: vi.fn(async () => ({ updatedAt: "2026-09-26T11:59:00Z", revision: "7" })),
      push,
    });
    const h = harness(account, () => true);
    await h.ui.init({ account, getBundle: () => "bundle-v1", parseBundle: vi.fn(), applyState: vi.fn() });
    [...h.actions().querySelectorAll("button")].find((b) => b.textContent === "Save").click();
    await tick(); await tick();
    expect(push).toHaveBeenNthCalledWith(1, "bundle-v1", "7");
    expect(push).toHaveBeenNthCalledWith(2, "bundle-v1", "8");
    expect(h.note()).toBe("Saved to your account.");
  });

  it("deletes the remote account without applying new local state", async () => {
    const applyState = vi.fn();
    const account = baseAccount({
      fetchAccount: vi.fn(async () => ({ available: true, user: { email: "person@example.com" } })),
      remoteMeta: vi.fn(async () => ({ updatedAt: null, revision: null })),
    });
    const h = harness(account, () => true);
    await h.ui.init({ account, getBundle: () => "bundle", parseBundle: vi.fn(), applyState });
    [...h.actions().querySelectorAll("button")].find((b) => b.textContent === "Delete account & cloud data").click();
    await tick();
    expect(account.deleteAccount).toHaveBeenCalledOnce();
    expect(applyState).not.toHaveBeenCalled();
    expect(h.actions().textContent).toContain("Sign in with Google");
    expect(h.note()).toContain("local progress is still on this device");
  });

  it("declines a conflict without retrying or adopting the remote revision", async () => {
    const push = vi.fn(async () => ({
      status: "conflict",
      remoteUpdatedAt: "2026-09-26T12:00:00Z",
      remoteRevision: "8",
    }));
    const account = baseAccount({
      fetchAccount: vi.fn(async () => ({ available: true, user: { email: "person@example.com" } })),
      remoteMeta: vi.fn(async () => ({ updatedAt: "2026-09-26T11:59:00Z", revision: "7" })),
      push,
    });
    const applyState = vi.fn();
    const h = harness(account, () => false);
    await h.ui.init({ account, getBundle: () => "bundle-v1", parseBundle: vi.fn(), applyState });

    [...h.actions().querySelectorAll("button")].find((b) => b.textContent === "Save").click();
    await tick(); await tick();

    expect(push).toHaveBeenCalledOnce();
    expect(push).toHaveBeenNthCalledWith(1, "bundle-v1", "7");
    expect(h.note()).toBe("Left the other device's copy alone.");
    expect(applyState).not.toHaveBeenCalled();

    // A later Save still uses the originally observed revision: declining the
    // conflict must not silently adopt the other device's revision "8".
    [...h.actions().querySelectorAll("button")].find((b) => b.textContent === "Save").click();
    await tick(); await tick();
    expect(push).toHaveBeenNthCalledWith(2, "bundle-v1", "7");
  });

  it("restores a saved copy and re-renders the account controls", async () => {
    const state = { lessons: { abc: true }, version: 2 };
    const parseBundle = vi.fn(() => ({ ok: true, warnings: [], state }));
    const applyState = vi.fn();
    const account = baseAccount({
      fetchAccount: vi.fn(async () => ({ available: true, user: { email: "person@example.com" } })),
      pull: vi.fn(async () => ({
        status: "ok",
        bundle: "saved-bundle",
        updatedAt: "2026-09-26T10:00:00Z",
        revision: "5",
      })),
    });
    const h = harness(account, () => true);
    await h.ui.init({ account, getBundle: () => "bundle", parseBundle, applyState });

    const sentinel = h.actions().ownerDocument.createElement("span");
    sentinel.id = "sentinel";
    h.actions().appendChild(sentinel);

    [...h.actions().querySelectorAll("button")].find((b) => b.textContent === "Restore").click();
    await tick(); await tick();

    expect(parseBundle).toHaveBeenCalledWith("saved-bundle");
    expect(applyState).toHaveBeenCalledOnce();
    expect(applyState).toHaveBeenCalledWith(state);
    expect(h.note()).toBe("Restored from your account.");
    // render() cleared and rebuilt the action buttons, removing the sentinel.
    expect(h.actions().querySelector("#sentinel")).toBeNull();
    expect([...h.actions().querySelectorAll("button")].map((b) => b.textContent)).toContain("Save");
  });

  it("does not apply a saved copy that cannot be parsed", async () => {
    const parseBundle = vi.fn(() => ({ ok: false, error: "bad JSON" }));
    const applyState = vi.fn();
    const account = baseAccount({
      fetchAccount: vi.fn(async () => ({ available: true, user: { email: "person@example.com" } })),
      pull: vi.fn(async () => ({ status: "ok", bundle: "garbage", updatedAt: "t", revision: "5" })),
    });
    const h = harness(account, () => true);
    await h.ui.init({ account, getBundle: () => "bundle", parseBundle, applyState });

    [...h.actions().querySelectorAll("button")].find((b) => b.textContent === "Restore").click();
    await tick(); await tick();

    expect(applyState).not.toHaveBeenCalled();
    expect(h.note()).toContain("saved copy could not be read");
  });

  it("reports an empty account on restore without applying state", async () => {
    const parseBundle = vi.fn();
    const applyState = vi.fn();
    const account = baseAccount({
      fetchAccount: vi.fn(async () => ({ available: true, user: { email: "person@example.com" } })),
      pull: vi.fn(async () => ({ status: "empty" })),
    });
    const h = harness(account, () => true);
    await h.ui.init({ account, getBundle: () => "bundle", parseBundle, applyState });

    [...h.actions().querySelectorAll("button")].find((b) => b.textContent === "Restore").click();
    await tick(); await tick();

    expect(parseBundle).not.toHaveBeenCalled();
    expect(applyState).not.toHaveBeenCalled();
    expect(h.note()).toBe("Nothing has been saved to this account yet.");
  });

  it("does not overwrite progress when the restore confirmation is declined", async () => {
    const parseBundle = vi.fn(() => ({ ok: true, warnings: [], state: { a: 1 } }));
    const applyState = vi.fn();
    const account = baseAccount({
      fetchAccount: vi.fn(async () => ({ available: true, user: { email: "person@example.com" } })),
      pull: vi.fn(async () => ({ status: "ok", bundle: "saved", updatedAt: "t", revision: "5" })),
    });
    const h = harness(account, () => false);
    await h.ui.init({ account, getBundle: () => "bundle", parseBundle, applyState });

    [...h.actions().querySelectorAll("button")].find((b) => b.textContent === "Restore").click();
    await tick(); await tick();

    expect(parseBundle).toHaveBeenCalledWith("saved");
    expect(applyState).not.toHaveBeenCalled();
  });

  it("hides the account panel when accounts are unavailable", async () => {
    const account = baseAccount({
      fetchAccount: vi.fn(async () => ({ available: false, user: null })),
    });
    const h = harness(account);
    h.panel().hidden = false; // prove render() hides it rather than leaving the initial state
    await h.ui.init({ account, getBundle: () => "bundle", parseBundle: vi.fn(), applyState: vi.fn() });
    expect(h.panel().hidden).toBe(true);
  });
});
