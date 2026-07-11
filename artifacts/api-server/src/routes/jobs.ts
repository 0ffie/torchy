import { Router } from "express";
import { z } from "zod";
import { db } from "@workspace/db";
import { jobs, businesses, serviceRequests, offers, jobStatusHistory } from "@workspace/db";
import { eq, and, desc, inArray } from "drizzle-orm";
import { requireAuth } from "../middleware/requireAuth";

const router = Router();

const JOB_STATUSES = ["waiting", "accepted", "provider_on_the_way", "arrived", "in_progress", "completed", "cancelled"] as const;
type JobStatus = typeof JOB_STATUSES[number];

const VALID_TRANSITIONS: Record<JobStatus, JobStatus[]> = {
  waiting: ["accepted", "cancelled"],
  accepted: ["provider_on_the_way", "cancelled"],
  provider_on_the_way: ["arrived", "cancelled"],
  arrived: ["in_progress", "cancelled"],
  in_progress: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

router.get("/jobs/mine", requireAuth, async (req, res) => {
  const [business] = await db
    .select({ id: businesses.id })
    .from(businesses)
    .where(eq(businesses.ownerId, req.user!.id))
    .limit(1);

  if (!business) {
    res.json({ jobs: [] });
    return;
  }

  const rows = await db
    .select({
      job: jobs,
      category: serviceRequests.category,
      description: serviceRequests.description,
      price: offers.price,
      currency: offers.currency,
    })
    .from(jobs)
    .innerJoin(serviceRequests, eq(jobs.requestId, serviceRequests.id))
    .innerJoin(offers, eq(jobs.offerId, offers.id))
    .where(eq(jobs.businessId, business.id))
    .orderBy(desc(jobs.createdAt));

  res.json({ jobs: rows });
});

router.get("/jobs/customer", requireAuth, async (req, res) => {
  const rows = await db
    .select({
      job: jobs,
      businessName: businesses.name,
      category: serviceRequests.category,
      price: offers.price,
      currency: offers.currency,
    })
    .from(jobs)
    .innerJoin(businesses, eq(jobs.businessId, businesses.id))
    .innerJoin(serviceRequests, eq(jobs.requestId, serviceRequests.id))
    .innerJoin(offers, eq(jobs.offerId, offers.id))
    .where(eq(jobs.customerId, req.user!.id))
    .orderBy(desc(jobs.createdAt));

  res.json({ jobs: rows });
});

router.patch("/jobs/:id/status", requireAuth, async (req, res) => {
  const jobId = parseInt(req.params.id as string);
  const { status, note } = req.body as { status: string; note?: string };

  if (!JOB_STATUSES.includes(status as JobStatus)) {
    res.status(400).json({ error: "Invalid status" });
    return;
  }

  const [business] = await db
    .select({ id: businesses.id })
    .from(businesses)
    .where(eq(businesses.ownerId, req.user!.id))
    .limit(1);

  if (!business) {
    res.status(403).json({ error: "Business profile required" });
    return;
  }

  const [job] = await db
    .select()
    .from(jobs)
    .where(and(eq(jobs.id, jobId), eq(jobs.businessId, business.id)))
    .limit(1);

  if (!job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }

  const currentStatus = job.status as JobStatus;
  const nextStatus = status as JobStatus;
  const validNext = VALID_TRANSITIONS[currentStatus] ?? [];

  if (!validNext.includes(nextStatus)) {
    res.status(400).json({ error: `Cannot transition from ${currentStatus} to ${nextStatus}` });
    return;
  }

  const [updated] = await db
    .update(jobs)
    .set({ status: nextStatus, updatedAt: new Date() })
    .where(eq(jobs.id, jobId))
    .returning();

  await db.insert(jobStatusHistory).values({
    jobId,
    status: nextStatus,
    note: note ?? null,
  });

  res.json({ job: updated });
});

export default router;
