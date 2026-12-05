import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createRequire } from "node:module";

const requireFromDb = createRequire(new URL("../../../lib/db/package.json", import.meta.url));
const pg = requireFromDb("pg");

const apiBaseUrl = process.env.API_BASE_URL;
if (!apiBaseUrl) throw new Error("API_BASE_URL is required");

const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const emailPrefix = `job-workflow-${runId}`;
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

async function register(label, role) {
  const result = await api("/auth/register", {
    method: "POST",
    body: {
      email: `${emailPrefix}-${label}@example.com`,
      password,
      name: `${label} workflow test`,
      role,
    },
  });
  assert.equal(result.response.status, 201, JSON.stringify(result.data));
  return result.data;
}

async function createBusiness(owner, name) {
  const result = await api("/businesses/me", {
    token: owner.accessToken,
    method: "POST",
    body: {
      name,
      description: "A test business that handles general household service requests.",
      categories: ["General Service"],
      serviceRadiusKm: 100,
      currency: "QAR",
    },
  });
  assert.equal(result.response.status, 201, JSON.stringify(result.data));
}

after(async () => {
  const testUsers = await pool.query("SELECT id FROM users WHERE email LIKE $1", [`${emailPrefix}-%`]);
  const userIds = testUsers.rows.map((row) => row.id);
  if (userIds.length > 0) {
    const jobScope = `
      SELECT jobs.id FROM jobs
      LEFT JOIN businesses ON businesses.id = jobs.business_id
      WHERE jobs.customer_id = ANY($1::int[]) OR businesses.owner_id = ANY($1::int[])`;
    await pool.query(`DELETE FROM payments WHERE job_id IN (${jobScope})`, [userIds]);
    await pool.query(`DELETE FROM jobs WHERE id IN (${jobScope})`, [userIds]);
    await pool.query("DELETE FROM service_requests WHERE customer_id = ANY($1::int[])", [userIds]);
    await pool.query("DELETE FROM businesses WHERE owner_id = ANY($1::int[])", [userIds]);
    await pool.query("DELETE FROM users WHERE id = ANY($1::int[])", [userIds]);
  }
  await pool.end();
});

test("request, offer and job statuses stay distinct and map to the seven customer statuses", async () => {
  const customer = await register("customer", "customer");
  const ownerA = await register("business-a", "business");
  const ownerB = await register("business-b", "business");
  await createBusiness(ownerA, "Workflow Test A");
  await createBusiness(ownerB, "Workflow Test B");

  const createRequest = async (description) => {
    const result = await api("/requests", {
      token: customer.accessToken,
      method: "POST",
      body: { description, category: "General Service", urgency: "medium" },
    });
    assert.equal(result.response.status, 201, JSON.stringify(result.data));
    return result.data;
  };
  const createOffer = async (owner, requestId) => {
    const result = await api(`/requests/${requestId}/offers`, {
      token: owner.accessToken,
      method: "POST",
      body: { price: 150, currency: "QAR", etaMinutes: 30, message: "We can help.", includedServices: [] },
    });
    assert.equal(result.response.status, 201, JSON.stringify(result.data));
    return result.data;
  };
  const getRequest = async (id) => (await api(`/requests/${id}`, { token: customer.accessToken })).data;
  const getJob = async (id) => (await api(`/jobs/${id}`, { token: customer.accessToken })).data;
  const patchStatus = (owner, jobId, status) =>
    api(`/jobs/${jobId}/status`, { token: owner.accessToken, method: "PATCH", body: { status } });
  const respond = (owner, jobId, action, body) =>
    api(`/jobs/${jobId}/${action}`, { token: owner.accessToken, method: "POST", body });

  // ── Rejecting one offer leaves the request open to other providers ──
  const request = await createRequest("Job workflow test");
  assert.equal(request.displayStatus, "pending");
  const offerA = await createOffer(ownerA, request.id);
  const reject = await api(`/offers/${offerA.id}/reject`, { token: customer.accessToken, method: "POST" });
  assert.equal(reject.response.status, 200, JSON.stringify(reject.data));
  const afterReject = await getRequest(request.id);
  assert.equal(afterReject.status, "receiving_offers");
  assert.equal(afterReject.displayStatus, "pending");
  const offerB = await createOffer(ownerB, request.id);

  const acceptance = await api(`/offers/${offerB.id}/accept`, { token: customer.accessToken, method: "POST" });
  assert.equal(acceptance.response.status, 200, JSON.stringify(acceptance.data));
  const jobId = acceptance.data.job.id;

  // ── Choosing an offer stays Pending until the provider accepts ──
  assert.equal((await getJob(jobId)).displayStatus, "pending");
  assert.equal((await getRequest(request.id)).displayStatus, "pending");
  const tooEarly = await patchStatus(ownerB, jobId, "on_the_way");
  assert.equal(tooEarly.response.status, 409, "tracking cannot start before the provider accepts");
  assert.equal((await respond(ownerA, jobId, "accept")).response.status, 403);
  const providerAccept = await respond(ownerB, jobId, "accept");
  assert.equal(providerAccept.response.status, 200, JSON.stringify(providerAccept.data));
  assert.equal(providerAccept.data.displayStatus, "accepted");
  assert.equal((await getRequest(request.id)).displayStatus, "accepted");
  assert.equal((await respond(ownerB, jobId, "decline")).response.status, 409, "an accepted job cannot be declined");
  assert.ok(
    (await api("/notifications", { token: customer.accessToken })).data.some(
      (n) => n.title === "Request Accepted!" && n.data?.jobId === jobId && n.data?.status === "accepted",
    ),
  );

  // ── Scheduled only after the customer confirms both date and time ──
  const earlyConfirm = await api(`/jobs/${jobId}/schedule/confirm`, {
    token: customer.accessToken,
    method: "POST",
    body: { date: "2099-01-15", time: "10:30" },
  });
  assert.equal(earlyConfirm.response.status, 409);
  const incomplete = await api(`/jobs/${jobId}/schedule`, {
    token: ownerB.accessToken,
    method: "POST",
    body: { date: "2099-01-15" },
  });
  assert.equal(incomplete.response.status, 400);
  const proposal = await api(`/jobs/${jobId}/schedule`, {
    token: ownerB.accessToken,
    method: "POST",
    body: { date: "2099-01-15", time: "10:30" },
  });
  assert.equal(proposal.response.status, 200, JSON.stringify(proposal.data));
  assert.equal(proposal.data.displayStatus, "accepted", "an unconfirmed proposal must not be Scheduled");
  const staleConfirm = await api(`/jobs/${jobId}/schedule/confirm`, {
    token: customer.accessToken,
    method: "POST",
    body: { date: "2099-01-15", time: "11:00" },
  });
  assert.equal(staleConfirm.response.status, 409);
  assert.equal(staleConfirm.data.code, "SCHEDULE_CHANGED");
  const confirm = await api(`/jobs/${jobId}/schedule/confirm`, {
    token: customer.accessToken,
    method: "POST",
    body: { date: "2099-01-15", time: "10:30" },
  });
  assert.equal(confirm.response.status, 200, JSON.stringify(confirm.data));
  assert.equal(confirm.data.displayStatus, "scheduled");

  // ── Intermediate tracking stages all read as In Progress ──
  for (const stage of ["on_the_way", "arrived", "in_progress"]) {
    const step = await patchStatus(ownerB, jobId, stage);
    assert.equal(step.response.status, 200, JSON.stringify(step.data));
    assert.equal(step.data.status, stage);
    assert.equal(step.data.displayStatus, "in_progress");
  }
  const requestDuringWork = await getRequest(request.id);
  assert.equal(requestDuringWork.status, "in_progress");
  assert.equal(requestDuringWork.displayStatus, "in_progress");

  // ── Provider rejects the cancellation: job stays active and customer is told ──
  const cancelRequest = await api(`/jobs/${jobId}/cancellation`, {
    token: customer.accessToken,
    method: "POST",
    body: { reason: "Changed my mind" },
  });
  assert.equal(cancelRequest.response.status, 200, JSON.stringify(cancelRequest.data));
  assert.equal(cancelRequest.data.cancellationStatus, "requested");
  assert.equal(cancelRequest.data.displayStatus, "in_progress");
  const duplicate = await api(`/jobs/${jobId}/cancellation`, { token: customer.accessToken, method: "POST" });
  assert.equal(duplicate.response.status, 409);
  assert.equal(duplicate.data.code, "CANCELLATION_PENDING");
  const blockedComplete = await patchStatus(ownerB, jobId, "completed");
  assert.equal(blockedComplete.response.status, 409);
  assert.equal(blockedComplete.data.code, "CANCELLATION_PENDING");
  const otherProvider = await api(`/jobs/${jobId}/cancellation/reject`, { token: ownerA.accessToken, method: "POST" });
  assert.equal(otherProvider.response.status, 403);

  const rejectCancel = await api(`/jobs/${jobId}/cancellation/reject`, { token: ownerB.accessToken, method: "POST" });
  assert.equal(rejectCancel.response.status, 200, JSON.stringify(rejectCancel.data));
  assert.equal(rejectCancel.data.status, "in_progress");
  assert.equal(rejectCancel.data.cancellationStatus, "rejected");
  const customerNotes = await api("/notifications", { token: customer.accessToken });
  assert.ok(customerNotes.data.some((n) => n.type === "cancellation_rejected" && n.data?.jobId === jobId));

  // ── Completed jobs cannot be cancelled ──
  const complete = await patchStatus(ownerB, jobId, "completed");
  assert.equal(complete.response.status, 200, JSON.stringify(complete.data));
  assert.equal(complete.data.displayStatus, "completed");
  assert.equal((await getRequest(request.id)).status, "completed");
  const lateCancel = await api(`/jobs/${jobId}/cancellation`, { token: customer.accessToken, method: "POST" });
  assert.equal(lateCancel.response.status, 409);
  assert.equal(lateCancel.data.code, "JOB_NOT_CANCELLABLE");

  // ── Every status change notifies customer and provider exactly once; nothing else does ──
  const statusNotes = await pool.query(
    `SELECT user_id, data->>'status' AS status, title FROM notifications
     WHERE dedupe_key IS NOT NULL AND data->>'jobId' = $1 ORDER BY id`,
    [jobId],
  );
  const expectedStatuses = [
    "pending",
    "accepted",
    "scheduled",
    "provider_on_the_way",
    "provider_arrived",
    "in_progress",
    "completed",
  ];
  for (const user of [customer, ownerB]) {
    const userId = Number(user.user?.id ?? user.id);
    const mine = statusNotes.rows.filter((row) => row.user_id === userId);
    assert.deepEqual(mine.map((row) => row.status), expectedStatuses, `status notifications for user ${userId}`);
  }
  const customerTitles = statusNotes.rows.filter((row) => row.user_id === Number(customer.user?.id ?? customer.id));
  assert.equal(customerTitles.at(-1).title, "Job Completed!");
  assert.equal(customerTitles[3].title, "Provider On the Way!");
  // Repeating a transition is refused (409) and must not notify again.
  assert.equal((await patchStatus(ownerB, jobId, "completed")).response.status, 409);
  const afterRepeat = await pool.query(
    "SELECT count(*)::int AS n FROM notifications WHERE dedupe_key IS NOT NULL AND data->>'jobId' = $1",
    [jobId],
  );
  assert.equal(afterRepeat.rows[0].n, statusNotes.rows.length);

  const history = await pool.query("SELECT status FROM job_status_history WHERE job_id = $1 ORDER BY id", [Number(jobId)]);
  assert.deepEqual(
    history.rows.map((row) => row.status),
    ["waiting", "accepted", "provider_on_the_way", "arrived", "in_progress", "completed"],
  );

  // ── Provider approves the cancellation: job and request are cancelled, both sides notified ──
  const second = await createRequest("Approved cancellation test");
  const secondOffer = await createOffer(ownerB, second.id);
  const secondAccept = await api(`/offers/${secondOffer.id}/accept`, { token: customer.accessToken, method: "POST" });
  const secondJobId = secondAccept.data.job.id;
  await respond(ownerB, secondJobId, "accept");
  await patchStatus(ownerB, secondJobId, "on_the_way");
  await patchStatus(ownerB, secondJobId, "arrived");
  await patchStatus(ownerB, secondJobId, "in_progress");
  await api(`/jobs/${secondJobId}/cancellation`, { token: customer.accessToken, method: "POST" });

  const [approve, rejectRace] = await Promise.all([
    api(`/jobs/${secondJobId}/cancellation/approve`, { token: ownerB.accessToken, method: "POST" }),
    api(`/jobs/${secondJobId}/cancellation/reject`, { token: ownerB.accessToken, method: "POST" }),
  ]);
  const statuses = [approve.response.status, rejectRace.response.status].sort();
  assert.deepEqual(statuses, [200, 409], "exactly one response to a cancellation request may win");

  const secondJob = await getJob(secondJobId);
  if (approve.response.status === 200) {
    assert.equal(secondJob.status, "cancelled");
    assert.equal(secondJob.displayStatus, "cancelled");
    const secondRequest = await getRequest(second.id);
    assert.equal(secondRequest.status, "cancelled");
    assert.equal(secondRequest.displayStatus, "cancelled");
    const providerNotes = await api("/notifications", { token: ownerB.accessToken });
    assert.ok(providerNotes.data.some((n) => n.title === "Job Cancelled" && n.data?.jobId === secondJobId));
    const customerCancelNotes = await api("/notifications", { token: customer.accessToken });
    assert.ok(customerCancelNotes.data.some((n) => n.title === "Job Cancelled" && n.data?.jobId === secondJobId));
  } else {
    assert.equal(secondJob.status, "in_progress");
    assert.equal(secondJob.cancellationStatus, "rejected");
  }

  // ── Pending, Accepted and Scheduled jobs are cancelled immediately, without provider approval ──
  for (const stage of ["pending", "accepted", "scheduled"]) {
    const free = await createRequest(`Free cancellation test ${stage}`);
    const freeOffer = await createOffer(ownerB, free.id);
    const freeAccept = await api(`/offers/${freeOffer.id}/accept`, { token: customer.accessToken, method: "POST" });
    const freeJobId = freeAccept.data.job.id;
    if (stage !== "pending") await respond(ownerB, freeJobId, "accept");
    if (stage === "scheduled") {
      await api(`/jobs/${freeJobId}/schedule`, {
        token: ownerB.accessToken,
        method: "POST",
        body: { date: "2099-02-01", time: "09:00" },
      });
      const freeConfirm = await api(`/jobs/${freeJobId}/schedule/confirm`, {
        token: customer.accessToken,
        method: "POST",
        body: { date: "2099-02-01", time: "09:00" },
      });
      assert.equal(freeConfirm.data.displayStatus, "scheduled");
    }

    const freeCancel = await api(`/jobs/${freeJobId}/cancellation`, {
      token: customer.accessToken,
      method: "POST",
      body: { reason: "No longer needed" },
    });
    assert.equal(freeCancel.response.status, 200, JSON.stringify(freeCancel.data));
    assert.equal(freeCancel.data.status, "cancelled");
    assert.equal(freeCancel.data.displayStatus, "cancelled");
    assert.notEqual(freeCancel.data.cancellationStatus, "requested");
    assert.equal((await getRequest(free.id)).displayStatus, "cancelled");
    const freeProviderNotes = await api("/notifications", { token: ownerB.accessToken });
    assert.ok(freeProviderNotes.data.some((n) => n.title === "Job Cancelled" && n.data?.jobId === freeJobId));
  }

  // ── Provider declines the chosen offer: Rejected, request closed, customer notified ──
  const declinedRequest = await createRequest("Provider decline test");
  const declinedOffer = await createOffer(ownerB, declinedRequest.id);
  const declinedAccept = await api(`/offers/${declinedOffer.id}/accept`, { token: customer.accessToken, method: "POST" });
  const declinedJobId = declinedAccept.data.job.id;
  const decline = await respond(ownerB, declinedJobId, "decline", { reason: "Fully booked" });
  assert.equal(decline.response.status, 200, JSON.stringify(decline.data));
  assert.equal(decline.data.displayStatus, "rejected");
  assert.equal((await getRequest(declinedRequest.id)).displayStatus, "rejected");
  assert.equal((await respond(ownerB, declinedJobId, "accept")).response.status, 409);
  const lateCustomerCancel = await api(`/jobs/${declinedJobId}/cancellation`, { token: customer.accessToken, method: "POST" });
  assert.equal(lateCustomerCancel.response.status, 409);
  assert.ok(
    (await api("/notifications", { token: customer.accessToken })).data.some(
      (n) => n.title === "Request Rejected" && n.data?.jobId === declinedJobId,
    ),
  );

  // ── Request-level changes notify the other side too ──
  const notesFor = async (user) => (await api("/notifications", { token: user.accessToken })).data;
  const contested = await createRequest("Losing offer notification test");
  await createOffer(ownerA, contested.id);
  const winningOffer = await createOffer(ownerB, contested.id);
  await api(`/offers/${winningOffer.id}/accept`, { token: customer.accessToken, method: "POST" });
  assert.ok(
    (await notesFor(ownerA)).some((n) => n.title === "Offer not selected" && n.data?.requestId === contested.id),
    "a provider whose offer lost must be notified",
  );

  const withdrawn = await createRequest("Pending cancellation notification test");
  await createOffer(ownerA, withdrawn.id);
  const pendingCancel = await api(`/requests/${withdrawn.id}/cancel`, { token: customer.accessToken, method: "POST" });
  assert.equal(pendingCancel.response.status, 200, JSON.stringify(pendingCancel.data));
  assert.ok(
    (await notesFor(ownerA)).some((n) => n.type === "request_update" && n.data?.requestId === withdrawn.id),
    "providers with offers must be notified when a pending request is cancelled",
  );

  // ── Rejected only when the request closed with every offer rejected ──
  const unanswered = await createRequest("Fully rejected request test");
  const lonelyOffer = await createOffer(ownerA, unanswered.id);
  await api(`/offers/${lonelyOffer.id}/reject`, { token: customer.accessToken, method: "POST" });
  assert.equal((await getRequest(unanswered.id)).displayStatus, "pending");
  await pool.query("UPDATE service_requests SET expires_at = now() - interval '1 minute' WHERE id = $1", [
    Number(unanswered.id),
  ]);
  const closed = await getRequest(unanswered.id);
  assert.equal(closed.status, "expired");
  assert.equal(closed.displayStatus, "rejected");
  assert.ok(
    (await notesFor(customer)).some((n) => n.title === "Request rejected" && n.data?.requestId === unanswered.id),
  );

  const silent = await createRequest("Expired without offers test");
  await pool.query("UPDATE service_requests SET expires_at = now() - interval '1 minute' WHERE id = $1", [
    Number(silent.id),
  ]);
  assert.equal((await getRequest(silent.id)).displayStatus, "cancelled");
  const expiryNotes = (await notesFor(customer)).filter((n) => n.data?.requestId === silent.id);
  assert.equal(expiryNotes.length, 1, "expiry must notify the customer exactly once");
  assert.equal(expiryNotes[0].title, "Request expired");
});
