import { Router } from "express";
import { z } from "zod";
import { db, businessRatings, jobs, businesses, users } from "@workspace/db";
import { eq, and, avg, count } from "drizzle-orm";
import { requireAuth, requireRole } from "../middleware/requireAuth";

const router = Router();

const SubmitRatingSchema = z.object({
  score: z.number().int().min(1).max(5),
  review: z.string().max(500).optional(),
});

router.get("/jobs/:jobId/rating", requireAuth, async (req, res) => {
  const jobId = parseInt(req.params.jobId as string, 10);
  if (isNaN(jobId)) {
    res.status(400).json({ error: "Invalid job ID" });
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

    const [rating] = await db
      .select()
      .from(businessRatings)
      .where(and(eq(businessRatings.jobId, jobId), eq(businessRatings.customerId, job.customerId)))
      .limit(1);

    if (!rating) {
      res.status(404).json({ error: "No rating found" });
      return;
    }

    res.json({
      id: rating.id.toString(),
      jobId: rating.jobId.toString(),
      customerId: rating.customerId.toString(),
      businessId: rating.businessId.toString(),
      score: rating.score,
      review: rating.review ?? null,
      createdAt: rating.createdAt.toISOString(),
      updatedAt: rating.updatedAt.toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to fetch rating");
    res.status(500).json({ error: "Failed to fetch rating" });
  }
});

router.post("/jobs/:jobId/rating", requireAuth, requireRole("customer"), async (req, res) => {
  const jobId = parseInt(req.params.jobId as string, 10);
  if (isNaN(jobId)) {
    res.status(400).json({ error: "Invalid job ID" });
    return;
  }

  const parsed = SubmitRatingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid rating", details: parsed.error.issues });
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

    if (job.status !== "completed") {
      res.status(409).json({ error: "Job must be completed before rating" });
      return;
    }

    const [existing] = await db
      .select()
      .from(businessRatings)
      .where(and(eq(businessRatings.jobId, jobId), eq(businessRatings.customerId, req.user!.id)))
      .limit(1);

    if (existing) {
      res.status(409).json({ error: "You have already rated this job" });
      return;
    }

    const reviewText = parsed.data.review?.trim() ?? null;

    const [created] = await db
      .insert(businessRatings)
      .values({
        jobId,
        customerId: req.user!.id,
        businessId: job.businessId,
        score: parsed.data.score,
        review: reviewText,
      })
      .returning();

    const [avgResult] = await db
      .select({
        avg: avg(businessRatings.score),
        total: count(businessRatings.id),
      })
      .from(businessRatings)
      .where(eq(businessRatings.businessId, job.businessId));

    res.status(201).json({
      rating: {
        id: created!.id.toString(),
        jobId: created!.jobId.toString(),
        customerId: created!.customerId.toString(),
        businessId: created!.businessId.toString(),
        score: created!.score,
        review: created!.review ?? null,
        createdAt: created!.createdAt.toISOString(),
        updatedAt: created!.updatedAt.toISOString(),
      },
      businessStats: {
        averageRating: avgResult?.avg ? parseFloat(Number(avgResult.avg).toFixed(1)) : null,
        totalReviews: Number(avgResult?.total ?? 0),
      },
    });
  } catch (err) {
    req.log.error({ err }, "Failed to submit rating");
    res.status(500).json({ error: "Failed to submit rating" });
  }
});

router.get("/businesses/:businessId/rating", requireAuth, async (req, res) => {
  const businessId = parseInt(req.params.businessId as string, 10);
  if (isNaN(businessId)) {
    res.status(400).json({ error: "Invalid business ID" });
    return;
  }

  try {
    const [result] = await db
      .select({
        avg: avg(businessRatings.score),
        total: count(businessRatings.id),
      })
      .from(businessRatings)
      .where(eq(businessRatings.businessId, businessId));

    res.json({
      businessId: businessId.toString(),
      averageRating: result?.avg ? parseFloat(Number(result.avg).toFixed(1)) : null,
      totalReviews: Number(result?.total ?? 0),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to fetch business rating");
    res.status(500).json({ error: "Failed to fetch business rating" });
  }
});

export default router;
