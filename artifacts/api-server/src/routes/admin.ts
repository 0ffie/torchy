import { Router } from "express";
import { z } from "zod";
import { db, contentReports, moderationActions, userModerationStatus, users, chatMessages } from "@workspace/db";
import { eq, desc, sql } from "drizzle-orm";
import { requireAuth } from "../middleware/requireAuth";

const router = Router();

/**
 * Admin access is granted to users whose email appears in the
 * ADMIN_EMAILS environment variable (comma-separated list).
 *
 * Example:
 *   ADMIN_EMAILS=admin@torchy.app,safety@torchy.app
 */
function isAdmin(email: string): boolean {
  const raw = process.env["ADMIN_EMAILS"] ?? "";
  if (!raw.trim()) return false;
  return raw.split(",").map((e) => e.trim().toLowerCase()).includes(email.toLowerCase());
}

function requireAdmin(req: any, res: any, next: any) {
  if (!req.user || !isAdmin(req.user.email)) {
    res.status(403).json({ error: "Admin access required" });
    return;
  }
  next();
}

/**
 * GET /admin/reports — moderation queue.
 *
 * Returns reports sorted newest-first. Includes urgency flag:
 *   urgent   — open report older than 12 hours
 *   critical — open report older than 22 hours (approaching Apple's 24-hour SLA)
 */
router.get("/admin/reports", requireAuth, requireAdmin, async (req, res) => {
  try {
    const reports = await db
      .select()
      .from(contentReports)
      .orderBy(desc(contentReports.createdAt));

    const now = Date.now();
    const enriched = await Promise.all(
      reports.map(async (r) => {
        const [reporter] = await db.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, r.reporterUserId)).limit(1);
        const [reported] = await db.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, r.reportedUserId)).limit(1);

        // Prior reports against the same user
        const priorCount = await db
          .select({ count: sql<number>`count(*)` })
          .from(contentReports)
          .where(eq(contentReports.reportedUserId, r.reportedUserId));

        // Fetch message content if available
        let messageBody: string | null = null;
        if (r.messageId) {
          const [msg] = await db.select({ body: chatMessages.body, type: chatMessages.type }).from(chatMessages).where(eq(chatMessages.id, r.messageId)).limit(1);
          messageBody = msg ? (msg.body ?? `[${msg.type} message]`) : null;
        }

        const ageMs = now - new Date(r.createdAt).getTime();
        const ageHours = ageMs / (1000 * 60 * 60);
        const urgency =
          r.status === "open" && ageHours >= 22 ? "critical"
          : r.status === "open" && ageHours >= 12 ? "urgent"
          : "normal";

        return {
          id: r.id.toString(),
          reporterUserId: r.reporterUserId.toString(),
          reporterName: reporter?.name ?? "Unknown",
          reporterEmail: reporter?.email ?? "",
          reportedUserId: r.reportedUserId.toString(),
          reportedName: reported?.name ?? "Unknown",
          reportedEmail: reported?.email ?? "",
          messageId: r.messageId?.toString() ?? null,
          conversationId: r.conversationId?.toString() ?? null,
          messageBody,
          reason: r.reason,
          details: r.details,
          status: r.status,
          source: r.source,
          moderationNotes: r.moderationNotes,
          urgency,
          ageHours: Math.round(ageHours),
          priorReportsAgainstUser: Number((priorCount[0] as any)?.count ?? 0),
          createdAt: r.createdAt.toISOString(),
        };
      })
    );

    res.json(enriched);
  } catch (err) {
    req.log.error({ err }, "Failed to fetch admin reports");
    res.status(500).json({ error: "Failed to fetch reports" });
  }
});

const ActionSchema = z.object({
  action: z.enum(["dismiss", "warn", "remove_content", "suspend", "ban"]),
  notes: z.string().max(2000).optional(),
});

/**
 * POST /admin/reports/:id/action — take a moderation action on a report.
 *
 * dismiss        — close the report with no further action
 * warn           — mark user as warned (stays active)
 * remove_content — delete the reported message (if messageId present)
 * suspend        — set user_moderation_status to "suspended"
 * ban            — set user_moderation_status to "banned"
 */
router.post("/admin/reports/:id/action", requireAuth, requireAdmin, async (req, res) => {
  const reportId = parseInt(req.params["id"] as string, 10);
  if (isNaN(reportId)) {
    res.status(400).json({ error: "Invalid report ID" });
    return;
  }

  const parsed = ActionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid action", details: parsed.error.issues });
    return;
  }

  const { action, notes } = parsed.data;

  try {
    const [report] = await db.select().from(contentReports).where(eq(contentReports.id, reportId)).limit(1);
    if (!report) {
      res.status(404).json({ error: "Report not found" });
      return;
    }

    // Record the moderation action
    await db.insert(moderationActions).values({
      reportId,
      moderatorId: req.user!.id,
      action,
      notes: notes ?? null,
    });

    // Update report status
    const newStatus = action === "dismiss" ? "dismissed" : "resolved";
    await db.update(contentReports)
      .set({ status: newStatus, moderationNotes: notes ?? null })
      .where(eq(contentReports.id, reportId));

    // Apply user-level moderation if needed
    if (action === "suspend" || action === "ban") {
      await db
        .insert(userModerationStatus)
        .values({
          userId: report.reportedUserId,
          status: action === "ban" ? "banned" : "suspended",
          reason: notes ?? `Moderation action: ${action}`,
        })
        .onConflictDoUpdate({
          target: userModerationStatus.userId,
          set: {
            status: action === "ban" ? "banned" : "suspended",
            reason: notes ?? `Moderation action: ${action}`,
            updatedAt: new Date(),
          },
        });
    }

    // Remove the reported message if action is remove_content
    if (action === "remove_content" && report.messageId) {
      await db.delete(chatMessages).where(eq(chatMessages.id, report.messageId));
    }

    req.log.info({ reportId, action, moderatorId: req.user!.id }, "Moderation action taken");
    res.json({ success: true, action, reportId: reportId.toString() });
  } catch (err) {
    req.log.error({ err }, "Failed to take moderation action");
    res.status(500).json({ error: "Failed to take action" });
  }
});

/**
 * GET /admin/stats — pending report counts for dashboard badge.
 */
router.get("/admin/stats", requireAuth, requireAdmin, async (req, res) => {
  try {
    const all = await db.select().from(contentReports).where(eq(contentReports.status, "open"));
    const now = Date.now();
    const urgent = all.filter((r) => {
      const ageH = (now - new Date(r.createdAt).getTime()) / 3_600_000;
      return ageH >= 12 && ageH < 22;
    }).length;
    const critical = all.filter((r) => {
      const ageH = (now - new Date(r.createdAt).getTime()) / 3_600_000;
      return ageH >= 22;
    }).length;
    res.json({ open: all.length, urgent, critical });
  } catch (err) {
    req.log.error({ err }, "Failed to fetch admin stats");
    res.status(500).json({ error: "Failed to fetch stats" });
  }
});

export default router;
