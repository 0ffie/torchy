import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createRequire } from "node:module";

const requireFromDb = createRequire(new URL("../../../lib/db/package.json", import.meta.url));
const pg = requireFromDb("pg");

const apiBaseUrl = process.env.API_BASE_URL;
if (!apiBaseUrl) throw new Error("API_BASE_URL is required");

const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const emailPrefix = `request-lifecycle-${runId}`;
const password = "TorchyTest123!";
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
async function api(path, { token, method = "GET", body } = {}) {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  return { response, data };
}

async function register(role) {
  const result = await api("/auth/register", {
    method: "POST",
    body: {
      email: `${emailPrefix}-${role}@example.com`,
      password,
      name: `${role} lifecycle test`,
      role,
    },
  });
  assert.equal(result.response.status, 201, JSON.stringify(result.data));
  return result.data;
}

after(async () => {
  const testUsers = await pool.query(
    "SELECT id FROM users WHERE email LIKE $1",
    [`${emailPrefix}-%`],
  );
  const userIds = testUsers.rows.map((row) => row.id);
  if (userIds.length > 0) {
    await pool.query(
      `DELETE FROM payments
       WHERE job_id IN (
         SELECT jobs.id
         FROM jobs
         LEFT JOIN businesses ON businesses.id = jobs.business_id
         WHERE jobs.customer_id = ANY($1::int[])
            OR businesses.owner_id = ANY($1::int[])
       )`,
      [userIds],
    );
    await pool.query(
      `DELETE FROM jobs
       WHERE customer_id = ANY($1::int[])
          OR business_id IN (SELECT id FROM businesses WHERE owner_id = ANY($1::int[]))`,
      [userIds],
    );
    await pool.query("DELETE FROM service_requests WHERE customer_id = ANY($1::int[])", [userIds]);
    await pool.query("DELETE FROM businesses WHERE owner_id = ANY($1::int[])", [userIds]);
    await pool.query("DELETE FROM users WHERE id = ANY($1::int[])", [userIds]);
  }
  await pool.end();
});

test("requests expire and cancel without losing history or allowing stale offers", async () => {
  const customer = await register("customer");
  const businessOwner = await register("business");

  const business = await api("/businesses/me", {
    token: businessOwner.accessToken,
    method: "POST",
    body: {
      name: "Lifecycle Test Services",
      description: "A test business that handles general household service requests.",
      categories: ["General Service"],
      serviceRadiusKm: 100,
      currency: "QAR",
    },
  });
  assert.equal(business.response.status, 201, JSON.stringify(business.data));

  const createRequest = async (description) => {
    const result = await api("/requests", {
      token: customer.accessToken,
      method: "POST",
      body: { description, category: "General Service", urgency: "medium" },
    });
    assert.equal(result.response.status, 201, JSON.stringify(result.data));
    assert.ok(new Date(result.data.expiresAt).getTime() > Date.now() + 6 * 24 * 60 * 60 * 1000);
    return result.data;
  };

  const createOffer = async (requestId) =>
    api(`/requests/${requestId}/offers`, {
      token: businessOwner.accessToken,
      method: "POST",
      body: {
        price: 150,
        currency: "QAR",
        etaMinutes: 30,
        message: "We can help with this request.",
        includedServices: ["Inspection", "Service"],
      },
    });

  const cancellable = await createRequest("Cancellation lifecycle test");
  const feedBeforeCancel = await api("/businesses/me/requests", {
    token: businessOwner.accessToken,
  });
  assert.equal(feedBeforeCancel.response.status, 200);
  assert.ok(feedBeforeCancel.data.some((request) => request.id === cancellable.id));

  const pendingOffer = await createOffer(cancellable.id);
  assert.equal(pendingOffer.response.status, 201, JSON.stringify(pendingOffer.data));

  const cancellation = await api(`/requests/${cancellable.id}/cancel`, {
    token: customer.accessToken,
    method: "POST",
  });
  assert.equal(cancellation.response.status, 200, JSON.stringify(cancellation.data));
  assert.equal(cancellation.data.status, "cancelled");
  assert.ok(cancellation.data.cancelledAt);
  assert.equal(cancellation.data.offers[0].status, "cancelled");

  const staleAccept = await api(`/offers/${pendingOffer.data.id}/accept`, {
    token: customer.accessToken,
    method: "POST",
  });
  assert.equal(staleAccept.response.status, 409);
  assert.equal(staleAccept.data.code, "REQUEST_UNAVAILABLE");

  const staleOffer = await createOffer(cancellable.id);
  assert.equal(staleOffer.response.status, 409);
  assert.equal(staleOffer.data.code, "REQUEST_UNAVAILABLE");
  const stalePatch = await api(`/requests/${cancellable.id}`, {
    token: customer.accessToken,
    method: "PATCH",
    body: { summary: "This must not revive the request", status: "receiving_offers" },
  });
  assert.equal(stalePatch.response.status, 409);
  const staleReject = await api(`/offers/${pendingOffer.data.id}/reject`, {
    token: customer.accessToken,
    method: "POST",
  });
  assert.equal(staleReject.response.status, 409);
  assert.equal(staleReject.data.code, "REQUEST_UNAVAILABLE");

  const feedAfterCancel = await api("/businesses/me/requests", {
    token: businessOwner.accessToken,
  });
  assert.ok(!feedAfterCancel.data.some((request) => request.id === cancellable.id));

  const expiring = await createRequest("Expiration lifecycle test");
  const expiringOffer = await createOffer(expiring.id);
  assert.equal(expiringOffer.response.status, 201, JSON.stringify(expiringOffer.data));
  await pool.query(
    "UPDATE service_requests SET expires_at = now() - interval '1 minute' WHERE id = $1",
    [Number(expiring.id)],
  );
  const expiredDetail = await api(`/requests/${expiring.id}`, {
    token: customer.accessToken,
  });
  assert.equal(expiredDetail.response.status, 200);
  assert.equal(expiredDetail.data.status, "expired");
  assert.equal((await createOffer(expiring.id)).response.status, 409);
  const expiredReject = await api(`/offers/${expiringOffer.data.id}/reject`, {
    token: customer.accessToken,
    method: "POST",
  });
  assert.equal(expiredReject.response.status, 409);
  assert.equal(expiredDetail.data.offers[0].status, "expired");

  const accepted = await createRequest("Accepted requests must not expire");
  const acceptedOffer = await createOffer(accepted.id);
  assert.equal(acceptedOffer.response.status, 201, JSON.stringify(acceptedOffer.data));
  const acceptance = await api(`/offers/${acceptedOffer.data.id}/accept`, {
    token: customer.accessToken,
    method: "POST",
  });
  assert.equal(acceptance.response.status, 200, JSON.stringify(acceptance.data));
  const acceptedReject = await api(`/offers/${acceptedOffer.data.id}/reject`, {
    token: customer.accessToken,
    method: "POST",
  });
  assert.equal(acceptedReject.response.status, 409);
  await pool.query(
    "UPDATE service_requests SET expires_at = now() - interval '1 minute' WHERE id = $1",
    [Number(accepted.id)],
  );
  const history = await api("/requests", { token: customer.accessToken });
  assert.equal(history.response.status, 200);
  assert.equal(history.data.find((request) => request.id === accepted.id)?.status, "accepted");
  assert.equal(history.data.find((request) => request.id === cancellable.id)?.status, "cancelled");
  assert.equal(history.data.find((request) => request.id === expiring.id)?.status, "expired");

  const racing = await createRequest("Cancellation and analysis update race test");
  const [cancelRace, patchRace] = await Promise.all([
    api(`/requests/${racing.id}/cancel`, {
      token: customer.accessToken,
      method: "POST",
    }),
    api(`/requests/${racing.id}`, {
      token: customer.accessToken,
      method: "PATCH",
      body: { summary: "Late analysis result", status: "receiving_offers" },
    }),
  ]);
  assert.ok([200, 409].includes(cancelRace.response.status));
  assert.ok([200, 409].includes(patchRace.response.status));
  const racingDetail = await api(`/requests/${racing.id}`, {
    token: customer.accessToken,
  });
  assert.notEqual(racingDetail.data.status, "open");
  if (cancelRace.response.status === 200) {
    assert.equal(racingDetail.data.status, "cancelled");
  }
});