import { Router } from "express";
import { z } from "zod";
import { db, payments, jobs, businesses, offers } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import { requireAuth, requireRole } from "../middleware/requireAuth";
import { getProvider } from "../payments";

const router = Router();

const CreatePaymentSchema = z.object({
  jobId: z.string().min(1),
  method: z.enum(["cash", "tap", "apple_pay", "card", "google_pay"]),
});

function formatPayment(p: typeof payments.$inferSelect) {
  return {
    id: p.id.toString(),
    jobId: p.jobId.toString(),
    amount: p.amount,
    currency: p.currency,
    status: p.status,
    method: p.method ?? null,
    provider: p.provider ?? null,
    transactionId: p.transactionId ?? null,
    paidAt: p.paidAt?.toISOString() ?? null,
    markedPaidBy: p.markedPaidBy?.toString() ?? null,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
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

    res.json(rows.map(formatPayment));
  } catch (err) {
    req.log.error({ err }, "Failed to fetch payments");
    res.status(500).json({ error: "Failed to fetch payments" });
  }
});

router.post("/payments", requireAuth, requireRole("customer"), async (req, res) => {
  const parsed = CreatePaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request", details: parsed.error.issues });
    return;
  }

  const jobId = parseInt(parsed.data.jobId, 10);
  if (isNaN(jobId)) {
    res.status(400).json({ error: "Invalid jobId" });
    return;
  }

  try {
    const [job] = await db.select().from(jobs).where(eq(jobs.id, jobId)).limit(1);
    if (!job) {
      res.status(404).json({ error: "Job not found" });
      return;
    }

    if (job.customerId !== req.user!.id) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    const existing = await db
      .select()
      .from(payments)
      .where(eq(payments.jobId, jobId))
      .limit(1);

    if (existing.length > 0) {
      res.status(409).json({ error: "Payment already exists for this job" });
      return;
    }

    const [offer] = await db.select().from(offers).where(eq(offers.id, job.offerId)).limit(1);
    const amount = offer?.price ?? 0;
    const currency = offer?.currency ?? "QAR";

    const method = parsed.data.method;
    const provider = getProvider(method);
    const result = await provider.createPayment({
      jobId,
      amount,
      currency,
      method,
      customerId: job.customerId,
    });

    if (result.status === "unavailable") {
      res.status(400).json({ error: result.message ?? "Payment method unavailable" });
      return;
    }

    const [payment] = await db
      .select()
      .from(payments)
      .where(eq(payments.id, result.paymentId!))
      .limit(1);

    res.status(201).json(formatPayment(payment!));
  } catch (err) {
    req.log.error({ err }, "Failed to create payment");
    res.status(500).json({ error: "Failed to create payment" });
  }
});

router.get("/payments/:jobId", requireAuth, async (req, res) => {
  const jobId = parseInt(req.params.jobId as string, 10);
  if (isNaN(jobId)) {
    res.status(400).json({ error: "Invalid jobId" });
    return;
  }

  try {
    const [job] = await db.select().from(jobs).where(eq(jobs.id, jobId)).limit(1);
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

    const [payment] = await db
      .select()
      .from(payments)
      .where(eq(payments.jobId, jobId))
      .limit(1);

    if (!payment) {
      res.status(404).json({ error: "Payment not found" });
      return;
    }

    res.json(formatPayment(payment));
  } catch (err) {
    req.log.error({ err }, "Failed to fetch payment by job");
    res.status(500).json({ error: "Failed to fetch payment" });
  }
});

router.patch("/payments/:id/confirm", requireAuth, requireRole("business"), async (req, res) => {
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

    const [job] = await db.select().from(jobs).where(eq(jobs.id, payment.jobId)).limit(1);
    if (!job) {
      res.status(404).json({ error: "Job not found" });
      return;
    }

    const [business] = await db
      .select({ id: businesses.id })
      .from(businesses)
      .where(eq(businesses.ownerId, req.user!.id))
      .limit(1);

    if (!business || job.businessId !== business.id) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    if (payment.status === "paid") {
      res.status(400).json({ error: "Payment already confirmed" });
      return;
    }

    const provider = getProvider((payment.method as any) ?? "cash");
    const result = await provider.confirmPayment({ paymentId: id, businessId: business.id });

    if (result.status === "unavailable") {
      res.status(400).json({ error: result.message ?? "Cannot confirm this payment method" });
      return;
    }

    const [updated] = await db
      .select()
      .from(payments)
      .where(eq(payments.id, id))
      .limit(1);

    res.json(formatPayment(updated!));
  } catch (err) {
    req.log.error({ err }, "Failed to confirm payment");
    res.status(500).json({ error: "Failed to confirm payment" });
  }
});

export default router;
