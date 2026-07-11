import { Router } from "express";
import { z } from "zod";
import { db, jobs, offers, serviceRequests, businesses, users } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth, requireRole } from "../middleware/requireAuth";
import { createNotification } from "../lib/notifications";

const router = Router();

const DB_TO_MOBILE_STATUS: Record<string, string> = {
  waiting: "pending",
  accepted: "pending",
  provider_on_the_way: "on_the_way",
  arrived: "arrived",
  in_progress: "in_progress",
  completed: "completed",
  cancelled: "cancelled",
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
  waiting: ["provider_on_the_way", "cancelled"],
  accepted: ["provider_on_the_way", "cancelled"],
  provider_on_the_way: ["arrived", "cancelled"],
  arrived: ["in_progress", "cancelled"],
  in_progress: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

const UpdateStatusSchema = z.object({
  status: z.enum(["pending", "on_the_way", "arrived", "in_progress", "completed", "cancelled"]),
});

async function formatJob(
  job: typeof jobs.$inferSelect,
  offer: typeof offers.$inferSelect | null,
  request: typeof serviceRequests.$inferSelect | null,
  customerName: string,
  businessName: string,
) {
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
    isPaid: false,
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
  };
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

    const dbStatus = MOBILE_TO_DB_STATUS[parsed.data.status] ?? parsed.data.status;
    const validNext = VALID_TRANSITIONS[job.status] ?? [];

    if (!validNext.includes(dbStatus)) {
      res.status(409).json({ error: `Cannot transition from ${job.status} to ${dbStatus}` });
      return;
    }

    const [updated] = await db
      .update(jobs)
      .set({ status: dbStatus as typeof job.status, updatedAt: new Date() })
      .where(eq(jobs.id, id))
      .returning();

    const [offer] = await db.select().from(offers).where(eq(offers.id, updated!.offerId)).limit(1);
    const [request] = await db.select().from(serviceRequests).where(eq(serviceRequests.id, updated!.requestId)).limit(1);
    const [customer] = await db.select().from(users).where(eq(users.id, updated!.customerId)).limit(1);

    const statusLabels: Record<string, string> = {
      provider_on_the_way: "is on the way",
      arrived: "has arrived",
      in_progress: "has started work",
      completed: "has completed the job",
      cancelled: "has cancelled the job",
    };
    const label = statusLabels[dbStatus] ?? `updated job status to ${dbStatus}`;

    await createNotification(
      updated!.customerId,
      dbStatus === "completed" ? "job_completed" : "job_update",
      "Job update",
      `${business.name} ${label}.`,
      { jobId: id.toString() }
    );

    res.json(await formatJob(updated!, offer ?? null, request ?? null, customer?.name ?? "Customer", business.name));
  } catch (err) {
    req.log.error({ err }, "Failed to update job status");
    res.status(500).json({ error: "Failed to update job status" });
  }
});

export default router;
