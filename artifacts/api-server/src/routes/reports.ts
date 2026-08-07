import { Router } from "express";
import { z } from "zod";
import { db, contentReports, users } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middleware/requireAuth";

const router = Router();

const VALID_REASONS = [
  "Harassment or bullying",
  "Hate or discrimination",
  "Threats or violence",
  "Sexual or inappropriate content",
  "Spam or scam",
  "Illegal activity",
  "Other",
] as const;

const ReportSchema = z.object({
  reportedUserId: z.number().int().positive(),
  reason: z.enum(VALID_REASONS),
  details: z.string().max(1000).optional(),
  messageId: z.number().int().positive().optional(),
  conversationId: z.number().int().positive().optional(),
});

/**
 * POST /reports — submit a content report.
 *
 * Apple requires the developer to act on every report within 24 hours.
 * New reports trigger a server-side log at WARN level so they surface in
 * monitoring. Set up alerting on WARN logs to receive immediate notification.
 */
router.post("/reports", requireAuth, async (req, res) => {
  const parsed = ReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid report", details: parsed.error.issues });
    return;
  }

  const { reportedUserId, reason, details, messageId, conversationId } = parsed.data;

  if (reportedUserId === req.user!.id) {
    res.status(400).json({ error: "Cannot report yourself" });
    return;
  }

  try {
    const [target] = await db.select().from(users).where(eq(users.id, reportedUserId)).limit(1);
    if (!target) {
      res.status(404).json({ error: "Reported user not found" });
      return;
    }

    const [inserted] = await db
      .insert(contentReports)
      .values({
        reporterUserId: req.user!.id,
        reportedUserId,
        messageId: messageId ?? null,
        conversationId: conversationId ?? null,
        reason,
        details: details ?? null,
        status: "open",
        source: "user_report",
      })
      .returning();

    // WARN log so that monitoring/alerting surfaces new reports immediately.
    // Apple requires action within 24 hours — operators must monitor this log level.
    req.log.warn(
      {
        reportId: inserted!.id,
        reporterUserId: req.user!.id,
        reportedUserId,
        reason,
      },
      "NEW_CONTENT_REPORT — action required within 24 hours"
    );

    res.status(201).json({
      id: inserted!.id.toString(),
      message: "Report submitted. Our moderation team will review it.",
    });
  } catch (err) {
    req.log.error({ err }, "Failed to submit report");
    res.status(500).json({ error: "Failed to submit report" });
  }
});

export default router;
