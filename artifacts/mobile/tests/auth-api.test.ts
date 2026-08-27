import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
  ApiError,
  buildApiClient,
  configureApiAuth,
} from "../lib/api.ts";
import { classifyRefreshFailure } from "../lib/authLifecycle.ts";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  configureApiAuth(null);
});

test("a 401 refreshes once and retries the original request with the new token", async () => {
  let currentToken = "expired-access";
  let refreshCalls = 0;
  const authorizationHeaders: string[] = [];

  globalThis.fetch = async (_input, init) => {
    authorizationHeaders.push(
      new Headers(init?.headers).get("Authorization") ?? "",
    );
    if (authorizationHeaders.length === 1) {
      return Response.json(
        { code: "AUTH_SESSION_EXPIRED" },
        { status: 401 },
      );
    }
    return Response.json({ ok: true }, { status: 200 });
  };

  configureApiAuth({
    getAccessToken: () => currentToken,
    refreshAccessToken: async () => {
      refreshCalls += 1;
      currentToken = "renewed-access";
      return true;
    },
  });

  const result = await buildApiClient("expired-access").get<{ ok: boolean }>(
    "/profile",
  );
  assert.deepEqual(result, { ok: true });
  assert.equal(refreshCalls, 1);
  assert.deepEqual(authorizationHeaders, [
    "Bearer expired-access",
    "Bearer renewed-access",
  ]);
});

test("a failed retry never enters an infinite refresh loop", async () => {
  let fetchCalls = 0;
  let refreshCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    return Response.json(
      { code: "AUTH_SESSION_EXPIRED", error: "expired" },
      { status: 401 },
    );
  };
  configureApiAuth({
    getAccessToken: () => "expired-access",
    refreshAccessToken: async () => {
      refreshCalls += 1;
      return true;
    },
  });

  await assert.rejects(
    () => buildApiClient("expired-access").get("/profile"),
    (error: unknown) =>
      error instanceof ApiError &&
      error.status === 401 &&
      error.code === "AUTH_SESSION_EXPIRED",
  );
  assert.equal(fetchCalls, 2);
  assert.equal(refreshCalls, 1);
});

test("network and server failures preserve stored sessions", () => {
  assert.equal(classifyRefreshFailure(0, "NETWORK_OFFLINE"), "preserve-session");
  assert.equal(classifyRefreshFailure(0, "REQUEST_TIMEOUT"), "preserve-session");
  assert.equal(classifyRefreshFailure(500, "AUTH_SERVER_ERROR"), "preserve-session");
  assert.equal(classifyRefreshFailure(503, undefined), "preserve-session");
});

test("only definitive refresh credential failures clear stored sessions", () => {
  assert.equal(
    classifyRefreshFailure(401, "AUTH_SESSION_EXPIRED"),
    "clear-session",
  );
  assert.equal(
    classifyRefreshFailure(403, "AUTH_ACCOUNT_DISABLED"),
    "clear-session",
  );
  assert.equal(
    classifyRefreshFailure(400, "AUTH_INVALID_REQUEST"),
    "clear-session",
  );
  assert.equal(
    classifyRefreshFailure(401, "AUTH_SERVER_ERROR"),
    "preserve-session",
  );
});