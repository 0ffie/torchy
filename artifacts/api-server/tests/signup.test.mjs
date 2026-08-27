import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createRequire } from "node:module";

const requireFromDb = createRequire(new URL("../../../lib/db/package.json", import.meta.url));
const pg = requireFromDb("pg");
const baseUrl = process.env.API_BASE_URL ?? "http://localhost:80/api";
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const emailPrefix = `signup-test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const password = "TorchySignup9!";

async function api(path, { method = "GET", body, token } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => ({}));
  return { response, data };
}

async function register(role, email = `${emailPrefix}-${role}@example.com`) {
  return api("/auth/register", {
    method: "POST",
    body: { email, password, name: `Signup Test ${role}`, role },
  });
}

test("new customer and business accounts create complete sessions and handle validation", async () => {
  const customer = await register("customer");
  const business = await register("business");

  assert.equal(customer.response.status, 201, JSON.stringify(customer.data));
  assert.equal(business.response.status, 201, JSON.stringify(business.data));
  assert.equal(customer.data.user.role, "customer");
  assert.equal(business.data.user.role, "business");
  assert.ok(customer.data.accessToken);
  assert.ok(customer.data.refreshToken);
  assert.ok(business.data.accessToken);
  assert.ok(business.data.refreshToken);

  const profile = await api("/profile", { token: customer.data.accessToken });
  assert.equal(profile.response.status, 200);
  assert.deepEqual(
    {
      onboardingCompleted: profile.data.onboardingCompleted,
      personalInfoCompleted: profile.data.personalInfoCompleted,
      locationStepCompleted: profile.data.locationStepCompleted,
      notificationStepCompleted: profile.data.notificationStepCompleted,
    },
    {
      onboardingCompleted: false,
      personalInfoCompleted: false,
      locationStepCompleted: false,
      notificationStepCompleted: false,
    },
  );

  const customerTermsBefore = await api("/terms/status", {
    token: customer.data.accessToken,
  });
  const businessTermsBefore = await api("/terms/status", {
    token: business.data.accessToken,
  });
  assert.equal(customerTermsBefore.data.accepted, false);
  assert.equal(businessTermsBefore.data.accepted, false);

  const acceptedTerms = await api("/terms/accept", {
    token: customer.data.accessToken,
    method: "POST",
    body: {},
  });
  assert.equal(acceptedTerms.response.status, 200);
  assert.equal(acceptedTerms.data.accepted, true);
  assert.equal(
    (await api("/terms/status", { token: customer.data.accessToken })).data.accepted,
    true,
  );
  assert.equal(
    (await api("/terms/status", { token: business.data.accessToken })).data.accepted,
    false,
  );

  const login = await api("/auth/login", {
    method: "POST",
    body: {
      email: `${emailPrefix}-customer@example.com`,
      password,
    },
  });
  assert.equal(login.response.status, 200);
  assert.ok(login.data.accessToken);
  assert.ok(login.data.refreshToken);

  const duplicate = await register(
    "customer",
    `${emailPrefix}-customer@example.com`,
  );
  assert.equal(duplicate.response.status, 409);
  assert.equal(duplicate.data.code, "AUTH_EMAIL_IN_USE");
  assert.equal(
    duplicate.data.error,
    "An account already exists with this email. Try signing in instead.",
  );

  const invalidEmail = await api("/auth/register", {
    method: "POST",
    body: {
      email: "not-an-email",
      password,
      name: "Invalid Email",
      role: "customer",
    },
  });
  assert.equal(invalidEmail.response.status, 400);
  assert.equal(invalidEmail.data.code, "AUTH_INVALID_EMAIL");
  assert.equal(invalidEmail.data.error, "Enter a valid email address.");

  const weakPassword = await api("/auth/register", {
    method: "POST",
    body: {
      email: `${emailPrefix}-weak@example.com`,
      password: "short",
      name: "Weak Password",
      role: "customer",
    },
  });
  assert.equal(weakPassword.response.status, 400);
  assert.equal(weakPassword.data.code, "AUTH_WEAK_PASSWORD");
  assert.equal(weakPassword.data.error, "Choose a stronger password.");
});

test("concurrent registration attempts create only one account", async () => {
  const email = `${emailPrefix}-race@example.com`;
  const results = await Promise.all([register("customer", email), register("customer", email)]);
  assert.deepEqual(
    results.map(({ response }) => response.status).sort((a, b) => a - b),
    [201, 409],
  );
  assert.equal(
    results.find(({ response }) => response.status === 409)?.data.code,
    "AUTH_EMAIL_IN_USE",
  );
});

after(async () => {
  const testUsers = await pool.query(
    "SELECT id FROM users WHERE email LIKE $1",
    [`${emailPrefix}-%`],
  );
  const userIds = testUsers.rows.map((row) => row.id);
  if (userIds.length > 0) {
    await pool.query("DELETE FROM users WHERE id = ANY($1::int[])", [userIds]);
  }
  await pool.end();
});