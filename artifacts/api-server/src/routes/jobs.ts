import { Router } from "express";
import { z } from "zod";
import { db, jobs, jobStatusHistory, offers, serviceRequests, businesses, users, payments } from "@workspace/db";
import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { requireAuth, requireRole } from "../middleware/requireAuth";
import { createNotification } from "../lib/notifications";
import { DB_STATUS_TO_NOTIFICATION, notifyJobStatusChange } from "../lib/jobStatusNotifications";
import {
  ACTIVE_JOB_STATUSES,
  PRE_SERVICE_JOB_STATUSES,
  jobCustomerStatus,
} from "../lib/customerStatus";

const router = Router();

const DB_TO_MOBILE_STATUS: Record<string, string> = {
  waiting: "pending",
  accepted: "pending",
  provider_on_the_way: "on_the_way",
  arrived: "arrived",
  in_progress: "in_progress",
  completed: "completed",
  cancelled: "cancelled",
  // The customer sees a declined job as Rejected via displayStatus; for tracking it has simply ended.
  declined: "cancelled",
};

const MOBILE_TO_DB_STATUS: Record<string, string> = {
  pending: "waiting",
  on_the_way: "provider_on_the_way",
  arrived: "arrived",
  in_progress: "in_progress",
  completed: "completed",
  cancelled: "cancelled",
};

const VALID_TRANSITIONS: Record<string, string[]> = {
  // The provider must accept or decline a newly chosen offer before tracking starts.
  waiting: [],
  accepted: ["provider_on_the_way", "cancelled"],
  provider_on_the_way: ["arrived", "cancelled"],
  arrived: ["in_progress", "cancelled"],
  in_progress: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
  declined: [],
};

const UpdateStatusSchema = z.object({
  status: z.enum(["pending", "on_the_way", "arrived", "in_progress", "completed", "cancelled"]),
});

const ScheduleSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
});

const CancellationRequestSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type JobRow = typeof jobs.$inferSelect;

// Job outcomes that the parent request must mirror.
const REQUEST_STATUS_FOR_JOB: Partial<Record<JobRow["status"], "in_progress" | "completed" | "cancelled">> = {
  in_progress: "in_progress",
  completed: "completed",
  cancelled: "cancelled",
  declined: "cancelled",
};

async function syncRequestWithJob(tx: Tx, job: JobRow, now: Date) {
  const requestStatus = REQUEST_STATUS_FOR_JOB[job.status];
  if (!requestStatus) return;
  await tx
    .update(serviceRequests)
    .set(requestStatus === "cancelled" ? { status: requestStatus, cancelledAt: now } : { status: requestStatus })
    .where(and(
      eq(serviceRequests.id, job.requestId),
      inArray(serviceRequests.status, ["accepted", "in_progress"]),
    ));
}

function isValidCalendarDate(value: string): boolean {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function formatTime(value: string | null): string | null {
  return value ? value.slice(0, 5) : null;
}

async function formatJob(
  job: typeof jobs.$inferSelect,
  offer: typeof offers.$inferSelect | null,
  request: typeof serviceRequests.$inferSelect | null,
  customerName: string,
  businessName: string,
) {
  // Derive isPaid from the payments table — the authoritative source of truth.
  // Do NOT hardcode false here; doing so causes every poll to silently revert
  // an optimistic mark-paid update.
  const [payment] = await db
    .select({ status: payments.status })
    .from(payments)
    .where(eq(payments.jobId, job.id))
    .limit(1);

  return {
    id: job.id.toString(),
    requestId: job.requestId.toString(),
    offerId: job.offerId.toString(),
    customerId: job.customerId.toString(),
    businessId: job.businessId.toString(),
    customerName,
    businessName,
    title: request?.summary ?? request?.description ?? "Service Job",
    category: request?.category ?? "General Service",
    price: offer?.price ?? 0,
    currency: offer?.currency ?? "USD",
    status: DB_TO_MOBILE_STATUS[job.status] ?? job.status,
    displayStatus: jobCustomerStatus(job),
    scheduledDate: job.scheduledDate ?? null,
    scheduledTime: formatTime(job.scheduledTime),
    scheduleProposedAt: job.scheduleProposedAt?.toISOString() ?? null,
    scheduleConfirmedAt: job.scheduleConfirmedAt?.toISOString() ?? null,
    cancellationStatus: job.cancellationStatus,
    cancellationReason: job.cancellationReason ?? null,
    cancellationRequestedAt: job.cancellationRequestedAt?.toISOString() ?? null,
    cancellationResolvedAt: job.cancellationResolvedAt?.toISOString() ?? null,
    isPaid: payment?.status === "paid",
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
  };
}

async function formatJobWithRelations(job: JobRow) {
  const [offer] = await db.select().from(offers).where(eq(offers.id, job.offerId)).limit(1);
  const [request] = await db.select().from(serviceRequests).where(eq(serviceRequests.id, job.requestId)).limit(1);
  const [customer] = await db.select().from(users).where(eq(users.id, job.customerId)).limit(1);
  const [business] = await db.select().from(businesses).where(eq(businesses.id, job.businessId)).limit(1);
  return formatJob(job, offer ?? null, request ?? null, customer?.name ?? "Customer", business?.name ?? "Business");
}

router.get("/jobs", requireAuth, async (req, res) => {
  try {
    let jobRows: (typeof jobs.$inferSelect)[];

    if (req.user!.role === "customer") {
      jobRows = await db.select().from(jobs).where(eq(jobs.customerId, req.user!.id)).orderBy(jobs.createdAt);
    } else {
      const [business] = await db
        .select()
        .from(businesses)
        .where(eq(businesses.ownerId, req.user!.id))
        .limit(1);

      if (!business) {
        res.json([]);
        return;
      }

      jobRows = await db.select().from(jobs).where(eq(jobs.businessId, business.id)).orderBy(jobs.createdAt);
    }

    const formatted = await Promise.all(
      jobRows.map(async (job) => {
        const [offer] = await db.select().from(offers).where(eq(offers.id, job.offerId)).limit(1);
        const [request] = await db.select().from(serviceRequests).where(eq(serviceRequests.id, job.requestId)).limit(1);
        const [customer] = await db.select().from(users).where(eq(users.id, job.customerId)).limit(1);
        const [business] = await db.select().from(businesses).where(eq(businesses.id, job.businessId)).limit(1);
        return formatJob(job, offer ?? null, request ?? null, customer?.name ?? "Customer", business?.name ?? "Business");
      })
    );

    res.json(formatted);
  } catch (err) {
    req.log.error({ err }, "Failed to fetch jobs");
    res.status(500).json({ error: "Failed to fetch jobs" });
  }
});

router.get("/jobs/:id", requireAuth, async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid job ID" });
    return;
  }

  try {
    const [job] = await db.select().from(jobs).where(eq(jobs.id, id)).limit(1);
    if (!job) {
      res.status(404).json({ error: "Job not found" });
      return;
    }

    if (req.user!.role === "customer" && job.customerId !== req.user!.id) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    if (req.user!.role === "business") {
      const [business] = await db.select().from(businesses).where(eq(businesses.ownerId, req.user!.id)).limit(1);
      if (!business || job.businessId !== business.id) {
        res.status(403).json({ error: "Forbidden" });
        return;
      }
    }

    const [offer] = await db.select().from(offers).where(eq(offers.id, job.offerId)).limit(1);
    const [request] = await db.select().from(serviceRequests).where(eq(serviceRequests.id, job.requestId)).limit(1);
    const [customer] = await db.select().from(users).where(eq(users.id, job.customerId)).limit(1);
    const [business] = await db.select().from(businesses).where(eq(businesses.id, job.businessId)).limit(1);

    res.json(await formatJob(job, offer ?? null, request ?? null, customer?.name ?? "Customer", business?.name ?? "Business"));
  } catch (err) {
    req.log.error({ err }, "Failed to fetch job");
    res.status(500).json({ error: "Failed to fetch job" });
  }
});

router.patch("/jobs/:id/status", requireAuth, requireRole("business"), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid job ID" });
    return;
  }

  const parsed = UpdateStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid status", details: parsed.error.issues });
    return;
  }

  try {
    const [job] = await db.select().from(jobs).where(eq(jobs.id, id)).limit(1);
    if (!job) {
      res.status(404).json({ error: "Job not found" });
      return;
    }

    const [business] = await db.select().from(businesses).where(eq(businesses.ownerId, req.user!.id)).limit(1);
    if (!business || job.businessId !== business.id) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    const dbStatus = (MOBILE_TO_DB_STATUS[parsed.data.status] ?? parsed.data.status) as JobRow["status"];
    const validNext = VALID_TRANSITIONS[job.status] ?? [];

    if (!validNext.includes(dbStatus)) {
      res.status(409).json({ error: `Cannot transition from ${job.status} to ${dbStatus}` });
      return;
    }

    // A pending customer cancellation must be answered first; cancelling directly counts as approving it.
    const resolvesCancellation = job.cancellationStatus === "requested" && dbStatus === "cancelled";
    if (job.cancellationStatus === "requested" && dbStatus !== "cancelled") {
      res.status(409).json({
        error: "Respond to the customer's cancellation request first",
        code: "CANCELLATION_PENDING",
      });
      return;
    }

    const now = new Date();
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(jobs)
        .set({
          status: dbStatus,
          updatedAt: now,
          ...(resolvesCancellation ? { cancellationStatus: "approved" as const, cancellationResolvedAt: now } : {}),
        })
        .where(and(
          eq(jobs.id, id),
          eq(jobs.status, job.status),
          eq(jobs.cancellationStatus, job.cancellationStatus),
        ))
        .returning();
      if (!row) return null;

      await syncRequestWithJob(tx, row, now);
      await tx.insert(jobStatusHistory).values({
        jobId: id,
        status: dbStatus,
        note: resolvesCancellation ? "customer cancellation approved" : null,
      });
      return row;
    });

    if (!updated) {
      res.status(409).json({ error: "Job was updated by someone else. Refresh and try again.", code: "JOB_CHANGED" });
      return;
    }

    const [offer] = await db.select().from(offers).where(eq(offers.id, updated!.offerId)).limit(1);
    const [request] = await db.select().from(serviceRequests).where(eq(serviceRequests.id, updated!.requestId)).limit(1);
    const [customer] = await db.select().from(users).where(eq(users.id, updated!.customerId)).limit(1);

    const notificationStatus = DB_STATUS_TO_NOTIFICATION[dbStatus];
    if (notificationStatus) await notifyJobStatusChange(updated, notificationStatus);

    res.json(await formatJob(updated!, offer ?? null, request ?? null, customer?.name ?? "Customer", business.name));
  } catch (err) {
    req.log.error({ err }, "Failed to update job status");
    res.status(500).json({ error: "Failed to update job status" });
  }
});

router.get("/jobs/:id/contact", requireAuth, async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid job ID" });
    return;
  }

  try {
    const [job] = await db.select().from(jobs).where(eq(jobs.id, id)).limit(1);
    if (!job) {
      res.status(404).json({ error: "Job not found" });
      return;
    }

    if (req.user!.role === "customer") {
      if (job.customerId !== req.user!.id) {
        res.status(403).json({ error: "Forbidden" });
        return;
      }
      const [business] = await db.select().from(businesses).where(eq(businesses.id, job.businessId)).limit(1);
      res.json({
        name: business?.name ?? "Provider",
        phone: business?.phone ?? null,
      });
    } else {
      const [business] = await db.select().from(businesses).where(eq(businesses.ownerId, req.user!.id)).limit(1);
      if (!business || job.businessId !== business.id) {
        res.status(403).json({ error: "Forbidden" });
        return;
      }
      const [customer] = await db.select().from(users).where(eq(users.id, job.customerId)).limit(1);
      res.json({
        name: customer?.name ?? "Customer",
        phone: customer?.phone ?? null,
      });
    }
  } catch (err) {
    req.log.error({ err }, "Failed to fetch contact info");
    res.status(500).json({ error: "Failed to fetch contact" });
  }
});

router.post("/jobs/:id/mark-paid", requireAuth, requireRole("business"), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid job ID" });
    return;
  }

  try {
    const [job] = await db.select().from(jobs).where(eq(jobs.id, id)).limit(1);
    if (!job) {
      res.status(404).json({ error: "Job not found" });
      return;
    }

    const [business] = await db.select().from(businesses).where(eq(businesses.ownerId, req.user!.id)).limit(1);
    if (!business || job.businessId !== business.id) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    if (job.status !== "completed") {
      res.status(409).json({ error: "Job must be completed before marking as paid" });
      return;
    }

    const [offer] = await db.select().from(offers).where(eq(offers.id, job.offerId)).limit(1);
    const amount = offer?.price ?? 0;
    const currency = offer?.currency ?? "QAR";

    const [existing] = await db.select().from(payments).where(eq(payments.jobId, id)).limit(1);

    if (existing && existing.status === "paid") {
      res.json({
        id: existing.id.toString(),
        jobId: existing.jobId.toString(),
        amount: existing.amount,
        currency: existing.currency,
        status: existing.status,
        method: existing.method ?? null,
        paidAt: existing.paidAt?.toISOString() ?? null,
        markedPaidBy: existing.markedPaidBy?.toString() ?? null,
        createdAt: existing.createdAt.toISOString(),
        updatedAt: existing.updatedAt.toISOString(),
      });
      return;
    }

    const now = new Date();

    let payment;
    if (existing) {
      [payment] = await db
        .update(payments)
        .set({ status: "paid", method: "cash", paidAt: now, markedPaidBy: req.user!.id, updatedAt: now })
        .where(eq(payments.id, existing.id))
        .returning();
    } else {
      [payment] = await db
        .insert(payments)
        .values({ jobId: id, amount, currency, status: "paid", method: "cash", paidAt: now, markedPaidBy: req.user!.id })
        .returning();
    }

    res.json({
      id: payment!.id.toString(),
      jobId: payment!.jobId.toString(),
      amount: payment!.amount,
      currency: payment!.currency,
      status: payment!.status,
      method: payment!.method ?? null,
      paidAt: payment!.paidAt?.toISOString() ?? null,
      markedPaidBy: payment!.markedPaidBy?.toString() ?? null,
      createdAt: payment!.createdAt.toISOString(),
      updatedAt: payment!.updatedAt.toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to mark job as paid");
    res.status(500).json({ error: "Failed to mark as paid" });
  }
});

type BusinessRow = typeof businesses.$inferSelect;

type JobAccess =
  | { ok: true; job: JobRow; business: BusinessRow | null }
  | { ok: false; status: number; error: string };

// Loads a job and confirms the caller is its customer or its business owner.
async function loadJobForUser(id: number, user: { id: number; role: string }): Promise<JobAccess> {
  const [job] = await db.select().from(jobs).where(eq(jobs.id, id)).limit(1);
  if (!job) return { ok: false, status: 404, error: "Job not found" };

  if (user.role === "business") {
    const [business] = await db.select().from(businesses).where(eq(businesses.ownerId, user.id)).limit(1);
    if (!business || job.businessId !== business.id) return { ok: false, status: 403, error: "Forbidden" };
    return { ok: true, job, business };
  }

  if (job.customerId !== user.id) return { ok: false, status: 403, error: "Forbidden" };
  return { ok: true, job, business: null };
}

function parseJobId(raw: unknown): number | null {
  const id = parseInt(raw as string, 10);
  return isNaN(id) ? null : id;
}

// ── Scheduling: provider proposes, customer confirms ────────────────────────

router.post("/jobs/:id/schedule", requireAuth, requireRole("business"), async (req, res) => {
  const id = parseJobId(req.params.id);
  if (id === null) {
    res.status(400).json({ error: "Invalid job ID" });
    return;
  }

  const parsed = ScheduleSchema.safeParse(req.body);
  if (!parsed.success || !isValidCalendarDate(parsed.data.date)) {
    res.status(400).json({ error: "A valid date (YYYY-MM-DD) and time (HH:MM) are required" });
    return;
  }
  const { date, time } = parsed.data;

  // Allow one day of slack so a provider in an earlier time zone can still pick "today".
  const earliest = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  if (date < earliest) {
    res.status(400).json({ error: "Service date cannot be in the past" });
    return;
  }

  try {
    const access = await loadJobForUser(id, req.user!);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }

    const now = new Date();
    const [updated] = await db
      .update(jobs)
      .set({
        scheduledDate: date,
        scheduledTime: time,
        scheduleProposedAt: now,
        scheduleConfirmedAt: null,
        updatedAt: now,
      })
      .where(and(eq(jobs.id, id), eq(jobs.status, "accepted")))
      .returning();

    if (!updated) {
      res.status(409).json({ error: "Scheduling is only possible after accepting and before setting off", code: "JOB_NOT_SCHEDULABLE" });
      return;
    }

    await createNotification(
      updated.customerId,
      "job_scheduled",
      "Confirm your service time",
      `${access.business!.name} proposed ${date} at ${time}. Please confirm.`,
      { jobId: id.toString() },
    );

    res.json(await formatJobWithRelations(updated));
  } catch (err) {
    req.log.error({ err }, "Failed to propose schedule");
    res.status(500).json({ error: "Failed to propose schedule" });
  }
});

router.post("/jobs/:id/schedule/confirm", requireAuth, requireRole("customer"), async (req, res) => {
  const id = parseJobId(req.params.id);
  if (id === null) {
    res.status(400).json({ error: "Invalid job ID" });
    return;
  }

  // The customer echoes the date/time they saw so a concurrent re-proposal is never confirmed blindly.
  const parsed = ScheduleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "The proposed date and time are required" });
    return;
  }

  try {
    const access = await loadJobForUser(id, req.user!);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }

    const now = new Date();
    const [updated] = await db
      .update(jobs)
      .set({ scheduleConfirmedAt: now, updatedAt: now })
      .where(and(
        eq(jobs.id, id),
        eq(jobs.customerId, req.user!.id),
        eq(jobs.status, "accepted"),
        eq(jobs.scheduledDate, parsed.data.date),
        eq(jobs.scheduledTime, parsed.data.time),
        isNull(jobs.scheduleConfirmedAt),
      ))
      .returning();

    if (!updated) {
      res.status(409).json({ error: "The proposed time has changed or is no longer available", code: "SCHEDULE_CHANGED" });
      return;
    }

    await notifyJobStatusChange(updated, "scheduled");

    res.json(await formatJobWithRelations(updated));
  } catch (err) {
    req.log.error({ err }, "Failed to confirm schedule");
    res.status(500).json({ error: "Failed to confirm schedule" });
  }
});

// ── Provider accepts or declines the offer the customer chose ──

const DeclineSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

router.post("/jobs/:id/accept", requireAuth, requireRole("business"), async (req, res) => {
  const id = parseJobId(req.params.id);
  if (id === null) {
    res.status(400).json({ error: "Invalid job ID" });
    return;
  }

  try {
    const access = await loadJobForUser(id, req.user!);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }

    const now = new Date();
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(jobs)
        .set({ status: "accepted", updatedAt: now })
        .where(and(eq(jobs.id, id), eq(jobs.status, "waiting")))
        .returning();
      if (!row) return null;
      await tx.insert(jobStatusHistory).values({ jobId: id, status: "accepted", note: "provider accepted" });
      return row;
    });

    if (!updated) {
      res.status(409).json({ error: "This job is no longer awaiting your response", code: "JOB_NOT_AWAITING_RESPONSE" });
      return;
    }

    await notifyJobStatusChange(updated, "accepted");
    res.json(await formatJobWithRelations(updated));
  } catch (err) {
    req.log.error({ err }, "Failed to accept job");
    res.status(500).json({ error: "Failed to accept job" });
  }
});

router.post("/jobs/:id/decline", requireAuth, requireRole("business"), async (req, res) => {
  const id = parseJobId(req.params.id);
  if (id === null) {
    res.status(400).json({ error: "Invalid job ID" });
    return;
  }

  const parsed = DeclineSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid decline reason" });
    return;
  }

  try {
    const access = await loadJobForUser(id, req.user!);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }

    const now = new Date();
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(jobs)
        .set({ status: "declined", updatedAt: now })
        .where(and(eq(jobs.id, id), eq(jobs.status, "waiting")))
        .returning();
      if (!row) return null;
      await syncRequestWithJob(tx, row, now);
      await tx.insert(jobStatusHistory).values({ jobId: id, status: "declined", note: parsed.data.reason || null });
      return row;
    });

    if (!updated) {
      res.status(409).json({ error: "This job is no longer awaiting your response", code: "JOB_NOT_AWAITING_RESPONSE" });
      return;
    }

    await notifyJobStatusChange(updated, "rejected");
    res.json(await formatJobWithRelations(updated));
  } catch (err) {
    req.log.error({ err }, "Failed to decline job");
    res.status(500).json({ error: "Failed to decline job" });
  }
});

// ── Customer cancellation of an active job, approved or rejected by the provider ──

router.post("/jobs/:id/cancellation", requireAuth, requireRole("customer"), async (req, res) => {
  const id = parseJobId(req.params.id);
  if (id === null) {
    res.status(400).json({ error: "Invalid job ID" });
    return;
  }

  const parsed = CancellationRequestSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid cancellation reason" });
    return;
  }

  try {
    const access = await loadJobForUser(id, req.user!);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }

    const now = new Date();

    // Before the provider sets off, the customer may cancel freely without approval.
    const cancelledFreely = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(jobs)
        .set({
          status: "cancelled",
          cancellationReason: parsed.data.reason || null,
          cancellationRequestedAt: now,
          cancellationResolvedAt: now,
          updatedAt: now,
        })
        .where(and(
          eq(jobs.id, id),
          eq(jobs.customerId, req.user!.id),
          inArray(jobs.status, [...PRE_SERVICE_JOB_STATUSES]),
        ))
        .returning();
      if (!row) return null;

      await syncRequestWithJob(tx, row, now);
      await tx.insert(jobStatusHistory).values({ jobId: id, status: "cancelled", note: "cancelled by customer before service" });
      return row;
    });

    if (cancelledFreely) {
      await notifyJobStatusChange(cancelledFreely, "cancelled");
      res.json(await formatJobWithRelations(cancelledFreely));
      return;
    }

    const [updated] = await db
      .update(jobs)
      .set({
        cancellationStatus: "requested",
        cancellationReason: parsed.data.reason || null,
        cancellationRequestedAt: now,
        cancellationResolvedAt: null,
        updatedAt: now,
      })
      .where(and(
        eq(jobs.id, id),
        eq(jobs.customerId, req.user!.id),
        inArray(jobs.status, [...ACTIVE_JOB_STATUSES]),
        ne(jobs.cancellationStatus, "requested"),
      ))
      .returning();

    if (!updated) {
      const pending = access.job.cancellationStatus === "requested";
      res.status(409).json(
        pending
          ? { error: "A cancellation request is already waiting for the provider", code: "CANCELLATION_PENDING" }
          : { error: "This job can no longer be cancelled", code: "JOB_NOT_CANCELLABLE" },
      );
      return;
    }

    const [business] = await db.select().from(businesses).where(eq(businesses.id, updated.businessId)).limit(1);
    if (business) {
      await createNotification(
        business.ownerId,
        "cancellation_requested",
        "Cancellation requested",
        parsed.data.reason
          ? `The customer asked to cancel this job: "${parsed.data.reason}". Approve or reject the request.`
          : "The customer asked to cancel this job. Approve or reject the request.",
        { jobId: id.toString() },
      );
    }

    res.json(await formatJobWithRelations(updated));
  } catch (err) {
    req.log.error({ err }, "Failed to request cancellation");
    res.status(500).json({ error: "Failed to request cancellation" });
  }
});

router.post("/jobs/:id/cancellation/approve", requireAuth, requireRole("business"), async (req, res) => {
  const id = parseJobId(req.params.id);
  if (id === null) {
    res.status(400).json({ error: "Invalid job ID" });
    return;
  }

  try {
    const access = await loadJobForUser(id, req.user!);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }

    const now = new Date();
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(jobs)
        .set({ status: "cancelled", cancellationStatus: "approved", cancellationResolvedAt: now, updatedAt: now })
        .where(and(
          eq(jobs.id, id),
          eq(jobs.cancellationStatus, "requested"),
          inArray(jobs.status, [...ACTIVE_JOB_STATUSES]),
        ))
        .returning();
      if (!row) return null;

      await syncRequestWithJob(tx, row, now);
      await tx.insert(jobStatusHistory).values({ jobId: id, status: "cancelled", note: "customer cancellation approved" });
      return row;
    });

    if (!updated) {
      res.status(409).json({ error: "There is no pending cancellation request for this job", code: "NO_PENDING_CANCELLATION" });
      return;
    }

    await notifyJobStatusChange(updated, "cancelled");
    res.json(await formatJobWithRelations(updated));
  } catch (err) {
    req.log.error({ err }, "Failed to approve cancellation");
    res.status(500).json({ error: "Failed to approve cancellation" });
  }
});

router.post("/jobs/:id/cancellation/reject", requireAuth, requireRole("business"), async (req, res) => {
  const id = parseJobId(req.params.id);
  if (id === null) {
    res.status(400).json({ error: "Invalid job ID" });
    return;
  }

  try {
    const access = await loadJobForUser(id, req.user!);
    if (!access.ok) {
      res.status(access.status).json({ error: access.error });
      return;
    }

    // The job keeps its current tracking status; only the cancellation request is closed.
    const now = new Date();
    const [updated] = await db
      .update(jobs)
      .set({ cancellationStatus: "rejected", cancellationResolvedAt: now, updatedAt: now })
      .where(and(
        eq(jobs.id, id),
        eq(jobs.cancellationStatus, "requested"),
        inArray(jobs.status, [...ACTIVE_JOB_STATUSES]),
      ))
      .returning();

    if (!updated) {
      res.status(409).json({ error: "There is no pending cancellation request for this job", code: "NO_PENDING_CANCELLATION" });
      return;
    }

    await createNotification(
      updated.customerId,
      "cancellation_rejected",
      "Cancellation request declined",
      `${access.business!.name} declined your cancellation request. The job will continue.`,
      { jobId: id.toString() },
    );

    res.json(await formatJobWithRelations(updated));
  } catch (err) {
    req.log.error({ err }, "Failed to reject cancellation");
    res.status(500).json({ error: "Failed to reject cancellation" });
  }
});

export default router;
