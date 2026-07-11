import { Router } from "express";
import { db, payments, jobs, businesses } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import { requireAuth } from "../middleware/requireAuth";

const router = Router();

function formatPayment(p: typeof payments.$inferSelect, jobId: string) {
  return {
    id: p.id.toString(),
    jobId,
    amount: p.amount,
    currency: p.currency,
    status: p.status,
    transactionId: p.transactionId ?? null,
    provider: p.provider ?? null,
    createdAt: p.createdAt.toISOString(),
  };
}

router.get("/payments", requireAuth, async (req, res) => {
  try {
    let jobIds: number[] = [];

    if (req.user!.role === "customer") {
      const userJobs = await db
        .select({ id: jobs.id })
        .from(jobs)
        .where(eq(jobs.customerId, req.user!.id));
      jobIds = userJobs.map((j) => j.id);
    } else {
      const [business] = await db
        .select({ id: businesses.id })
        .from(businesses)
        .where(eq(businesses.ownerId, req.user!.id))
        .limit(1);
      if (business) {
        const businessJobs = await db
          .select({ id: jobs.id })
          .from(jobs)
          .where(eq(jobs.businessId, business.id));
        jobIds = businessJobs.map((j) => j.id);
      }
    }

    if (jobIds.length === 0) {
      res.json([]);
      return;
    }

    const rows = await db
      .select()
      .from(payments)
      .where(inArray(payments.jobId, jobIds))
      .orderBy(payments.createdAt);

    res.json(rows.map((p) => formatPayment(p, p.jobId.toString())));
  } catch (err) {
    req.log.error({ err }, "Failed to fetch payments");
    res.status(500).json({ error: "Failed to fetch payments" });
  }
});

router.get("/payments/:id", requireAuth, async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid payment ID" });
    return;
  }

  try {
    const [payment] = await db
      .select()
      .from(payments)
      .where(eq(payments.id, id))
      .limit(1);

    if (!payment) {
      res.status(404).json({ error: "Payment not found" });
      return;
    }

    const [job] = await db
      .select()
      .from(jobs)
      .where(eq(jobs.id, payment.jobId))
      .limit(1);

    if (!job) {
      res.status(404).json({ error: "Job not found" });
      return;
    }

    if (req.user!.role === "customer" && job.customerId !== req.user!.id) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    if (req.user!.role === "business") {
      const [business] = await db
        .select({ id: businesses.id })
        .from(businesses)
        .where(eq(businesses.ownerId, req.user!.id))
        .limit(1);
      if (!business || job.businessId !== business.id) {
        res.status(403).json({ error: "Forbidden" });
        return;
      }
    }

    res.json(formatPayment(payment, payment.jobId.toString()));
  } catch (err) {
    req.log.error({ err }, "Failed to fetch payment");
    res.status(500).json({ error: "Failed to fetch payment" });
  }
});

export default router;
