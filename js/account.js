/* Road Ready — Google account and cross-device sync.
 *
 * A plain global script like the rest of this app: no build step, no modules.
 *
 * Sync carries exactly the backup bundle that Export/Import already produces
 * (Core.exportBundle / Core.parseImport). Signing in does not introduce a
 * second notion of "all my progress" — it stores that same bundle, so there is
 * one format and one restore path to keep correct rather than two that drift.
 *
 * The whole feature is inert unless a deployment configures it. Opening
 * index.html straight from disk, as the README describes, hits no API at all
 * and the account panel never appears.
 */
"use strict";

(function () {
  const SIGNED_OUT = { available: false, user: null };

  /* A fetch rejection (offline, DNS failure, aborted request) is a normal
   * outcome for an offline-first app, not an exception for the click handler to
   * swallow: without a result object the Settings note stayed on "Saving…"
   * forever and the learner got no explanation. */
  function unreachable() {
    return { status: "error", message: "Could not reach the server. Check your connection and try again." };
  }

  /** Who is signed in, and whether sign-in exists on this deployment at all. */
  async function fetchAccount() {
    try {
      const response = await fetch("/api/auth/session", { headers: { accept: "application/json" } });
      if (!response.ok) return SIGNED_OUT;
      const body = await response.json().catch(() => ({}));
      return { available: Boolean(body.available), user: body.user || null };
    } catch {
      // file:// or a plain static host has no API routes. "No accounts" is the
      // right answer there, not a broken screen.
      return SIGNED_OUT;
    }
  }

  function startGoogleSignIn() {
    // A full navigation: the consent screen is Google's page, not ours.
    window.location.href = "/api/auth/google";
  }

  async function signOut() {
    try {
      await fetch("/api/auth/signout", { method: "POST" });
    } catch {
      /* signing out must never fail loudly */
    }
  }

  async function remoteMeta() {
    // ?meta=1 asks for the snapshot's timestamp and revision only. Reading the
    // whole backup bundle for those two columns shipped up to 4 MB on every
    // Settings open.
    const response = await fetch("/api/sync?meta=1", { headers: { accept: "application/json" } });
    if (!response.ok) return { updatedAt: null, revision: null };
    const body = await response.json().catch(() => ({}));
    return {
      updatedAt: (body.state && body.state.updated_at) || null,
      revision: (body.state && body.state.revision) || null,
    };
  }

  async function remoteUpdatedAt() {
    return (await remoteMeta()).updatedAt;
  }

  /**
   * Uploads `bundleText` (the JSON string Core.exportBundle returns).
   *
   * `expectedRevision` is the exact revision the caller last observed. The
   * server checks it atomically with the write.
   */
  async function push(bundleText, expectedRevision) {
    let response;
    try {
      response = await fetch("/api/sync", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          payload: { bundle: bundleText },
          version: 1,
          expectedRevision: expectedRevision == null ? null : expectedRevision,
        }),
      });
    } catch { return unreachable(); }
    if (response.status === 401) return { status: "signed-out" };
    if (response.status === 409) {
      const body = await response.json().catch(() => ({}));
      return {
        status: "conflict",
        remoteUpdatedAt: body.updated_at || null,
        remoteRevision: body.revision || null,
      };
    }
    if (response.status === 503) {
      return { status: "unavailable", message: "Sync is not configured for this deployment." };
    }
    if (!response.ok) {
      // A non-JSON error body must not throw here: an unguarded parse
      // rejected the promise, the caller never saw a message, and the button
      // looked as if it had done nothing.
      const body = await response.json().catch(() => ({}));
      return { status: "error", message: body.error || "Sync failed (" + response.status + ")" };
    }
    const body = await response.json().catch(() => ({}));
    return { status: "ok", updatedAt: body.updated_at, revision: body.revision };
  }

  /** Downloads this account's bundle as text, for Core.parseImport to validate. */
  async function pull() {
    let response;
    try {
      response = await fetch("/api/sync", { headers: { accept: "application/json" } });
    } catch { return unreachable(); }
    if (response.status === 401) return { status: "signed-out" };
    if (response.status === 503) {
      return { status: "unavailable", message: "Sync is not configured for this deployment." };
    }
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      return { status: "error", message: body.error || "Sync failed (" + response.status + ")" };
    }
    // Guarded: a body that is not JSON must produce a message, not a rejected
    // promise that leaves the Restore button apparently inert.
    const body = await response.json().catch(() => ({}));
    if (!body.state || !body.state.payload || typeof body.state.payload.bundle !== "string") {
      return { status: "empty" };
    }
    return {
      status: "ok",
      bundle: body.state.payload.bundle,
      updatedAt: body.state.updated_at,
      revision: body.state.revision || null,
    };
  }

  /** Removes the account's copy. This device keeps its progress. */
  async function deleteRemote() {
    let response;
    try {
      response = await fetch("/api/sync", { method: "DELETE" });
    } catch { return unreachable(); }
    if (!response.ok) return { status: "error", message: "Delete failed (" + response.status + ")" };
    return { status: "empty" };
  }

  /** Deletes the signed-in account and its cloud snapshot. Local data remains. */
  async function deleteAccount() {
    let response;
    try {
      response = await fetch("/api/account", { method: "DELETE" });
    } catch { return unreachable(); }
    if (response.status === 401) return { status: "signed-out" };
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      return { status: "error", message: body.error || "Account deletion failed (" + response.status + ")" };
    }
    return { status: "ok" };
  }

  /**
   * Reads and clears the ?signin=… the OAuth callback returns with, so a
   * refresh does not repeat the message.
   */
  function consumeSignInOutcome() {
    const params = new URLSearchParams(window.location.search);
    const outcome = params.get("signin");
    if (!outcome) return null;
    params.delete("signin");
    params.delete("reason");
    const query = params.toString();
    window.history.replaceState({}, "", window.location.pathname + (query ? "?" + query : ""));
    if (outcome === "ok") return "Signed in.";
    if (outcome === "cancelled") return "Sign-in cancelled.";
    return "Sign-in failed. Please try again.";
  }

  window.RoadReadyAccount = {
    fetchAccount,
    startGoogleSignIn,
    signOut,
    remoteMeta,
    remoteUpdatedAt,
    push,
    pull,
    deleteRemote,
    deleteAccount,
    consumeSignInOutcome,
  };
})();
