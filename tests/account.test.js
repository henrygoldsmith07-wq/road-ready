/* Account transport: network failures are results the UI can show, not
 * rejected promises that leave Settings stuck on "Saving…". */
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SRC = readFileSync(fileURLToPath(new URL("../js/account.js", import.meta.url)), "utf8");

function client(fetchImpl) {
  const scope = { location: { href: "https://road.ready/" }, window: {} };
  new Function("window", "fetch", "location", SRC)(scope.window, fetchImpl, scope.location);
  return scope.window.RoadReadyAccount;
}

function jsonResponse(status, body) {
  return { status, ok: status >= 200 && status < 300, json: async () => body };
}

// consumeSignInOutcome reads window.location / window.history, which the plain
// `client` helper above does not provide. Build a window with a real search
// string and a replaceState spy so the URL-rewrite behaviour can be asserted.
function clientWithLocation(search, pathname = "/settings") {
  const replaceState = vi.fn();
  const scope = {
    window: {
      location: { search, pathname },
      history: { replaceState },
    },
  };
  new Function("window", "fetch", "location", SRC)(
    scope.window,
    vi.fn(async () => jsonResponse(200, {})),
    { href: "https://road.ready/" }
  );
  return { account: scope.window.RoadReadyAccount, replaceState };
}

describe("account transport", () => {
  it("reports an offline push as a result, not a rejection", async () => {
    const account = client(vi.fn(() => Promise.reject(new TypeError("Failed to fetch"))));
    await expect(account.push("{}", null)).resolves.toMatchObject({
      status: "error",
      message: /check your connection/i,
    });
  });

  it("reports offline restore, delete-copy and delete-account the same way", async () => {
    const account = client(vi.fn(() => { throw new Error("offline"); }));
    expect(await account.pull()).toMatchObject({ status: "error", message: /connection/i });
    expect(await account.deleteRemote()).toMatchObject({ status: "error", message: /connection/i });
    expect(await account.deleteAccount()).toMatchObject({ status: "error", message: /connection/i });
  });

  it("keeps the successful and conflict paths unchanged", async () => {
    const ok = client(vi.fn(async () => jsonResponse(200, { updated_at: "t", revision: "3" })));
    expect(await ok.push("{}", "2")).toEqual({ status: "ok", updatedAt: "t", revision: "3" });
    const conflict = client(vi.fn(async () => jsonResponse(409, { updated_at: "t2", revision: "4" })));
    expect(await conflict.push("{}", "2")).toEqual({
      status: "conflict", remoteUpdatedAt: "t2", remoteRevision: "4",
    });
  });

  it("maps a 401 to signed-out for push, pull and deleteAccount", async () => {
    const account = client(vi.fn(async () => jsonResponse(401, {})));
    expect(await account.push("{}", "2")).toEqual({ status: "signed-out" });
    expect(await account.pull()).toEqual({ status: "signed-out" });
    expect(await account.deleteAccount()).toEqual({ status: "signed-out" });
  });

  it("maps a 503 to unavailable for push and pull", async () => {
    const account = client(vi.fn(async () => jsonResponse(503, {})));
    const expected = { status: "unavailable", message: "Sync is not configured for this deployment." };
    expect(await account.push("{}", "2")).toEqual(expected);
    expect(await account.pull()).toEqual(expected);
  });
});

describe("consumeSignInOutcome", () => {
  it("reports a successful sign-in and strips the sign-in params from the URL", () => {
    const { account, replaceState } = clientWithLocation("?signin=ok&reason=google&keep=1", "/settings");
    expect(account.consumeSignInOutcome()).toBe("Signed in.");
    expect(replaceState).toHaveBeenCalledOnce();
    expect(replaceState).toHaveBeenCalledWith({}, "", "/settings?keep=1");
  });

  it("reports cancelled and failed sign-ins and clears their params", () => {
    const cancelled = clientWithLocation("?signin=cancelled", "/");
    expect(cancelled.account.consumeSignInOutcome()).toBe("Sign-in cancelled.");
    expect(cancelled.replaceState).toHaveBeenCalledWith({}, "", "/");

    const failed = clientWithLocation("?signin=error", "/");
    expect(failed.account.consumeSignInOutcome()).toBe("Sign-in failed. Please try again.");
    expect(failed.replaceState).toHaveBeenCalledWith({}, "", "/");
  });

  it("returns null and leaves the URL alone when there is no sign-in result", () => {
    const { account, replaceState } = clientWithLocation("?keep=1", "/settings");
    expect(account.consumeSignInOutcome()).toBeNull();
    expect(replaceState).not.toHaveBeenCalled();
  });
});
