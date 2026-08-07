import { Router } from "express";
import { db, termsAcceptances, TERMS_VERSION } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { requireAuth } from "../middleware/requireAuth";

const router = Router();

/** GET /terms/status — returns whether the current user has accepted the current terms version. */
router.get("/terms/status", requireAuth, async (req, res) => {
  try {
    const [row] = await db
      .select()
      .from(termsAcceptances)
      .where(
        and(
          eq(termsAcceptances.userId, req.user!.id),
          eq(termsAcceptances.termsVersion, TERMS_VERSION)
        )
      )
      .limit(1);

    res.json({
      accepted: !!row,
      currentVersion: TERMS_VERSION,
      acceptedAt: row?.acceptedAt?.toISOString() ?? null,
    });
  } catch (err) {
    req.log.error({ err }, "Failed to check terms status");
    res.status(500).json({ error: "Failed to check terms status" });
  }
});

/** POST /terms/accept — record that the current user has accepted the current terms version. */
router.post("/terms/accept", requireAuth, async (req, res) => {
  try {
    // Upsert: if row already exists, treat as success (idempotent).
    const existing = await db
      .select()
      .from(termsAcceptances)
      .where(
        and(
          eq(termsAcceptances.userId, req.user!.id),
          eq(termsAcceptances.termsVersion, TERMS_VERSION)
        )
      )
      .limit(1);

    if (existing.length === 0) {
      await db.insert(termsAcceptances).values({
        userId: req.user!.id,
        termsVersion: TERMS_VERSION,
      });
    }

    res.json({ accepted: true, version: TERMS_VERSION });
  } catch (err) {
    req.log.error({ err }, "Failed to record terms acceptance");
    res.status(500).json({ error: "Failed to record terms acceptance" });
  }
});

export default router;
