import { Router } from "express";
import { z } from "zod";
import { db, userBlocks, users, contentReports } from "@workspace/db";
import { and, eq, or } from "drizzle-orm";
import { requireAuth } from "../middleware/requireAuth";

const router = Router();

/** GET /blocks — list users the current user has blocked, with profile info. */
router.get("/blocks", requireAuth, async (req, res) => {
  try {
    const rows = await db
      .select({
        blockedUserId: userBlocks.blockedUserId,
        createdAt: userBlocks.createdAt,
        name: users.name,
        role: users.role,
      })
      .from(userBlocks)
      .innerJoin(users, eq(users.id, userBlocks.blockedUserId))
      .where(eq(userBlocks.blockerUserId, req.user!.id));

    res.json(
      rows.map((r) => ({
        blockedUserId: r.blockedUserId.toString(),
        createdAt: r.createdAt.toISOString(),
        name: r.name,
        role: r.role,
      }))
    );
  } catch (err) {
    req.log.error({ err }, "Failed to list blocks");
    res.status(500).json({ error: "Failed to list blocks" });
  }
});

const BlockSchema = z.object({
  blockedUserId: z.number().int().positive(),
  /** Optional: conversation context for the auto-generated moderation event. */
  conversationId: z.number().int().positive().optional(),
  messageId: z.number().int().positive().optional(),
  reason: z.string().max(300).optional(),
});

/**
 * POST /blocks — block a user.
 *
 * Per Apple Guideline 1.2:
 *  - Must immediately remove/hide the blocked user's content from the blocker's experience.
 *  - Must notify the moderation system automatically (creates a content_report with source "user_block").
 *  - Must prevent future contact on the backend (enforced in message-send endpoints).
 */
router.post("/blocks", requireAuth, async (req, res) => {
  const parsed = BlockSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request", details: parsed.error.issues });
    return;
  }

  const { blockedUserId, conversationId, messageId, reason } = parsed.data;

  if (blockedUserId === req.user!.id) {
    res.status(400).json({ error: "Cannot block yourself" });
    return;
  }

  try {
    // Verify the target user exists.
    const [target] = await db.select().from(users).where(eq(users.id, blockedUserId)).limit(1);
    if (!target) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    // Insert block (ignore conflict — idempotent).
    await db
      .insert(userBlocks)
      .values({ blockerUserId: req.user!.id, blockedUserId })
      .onConflictDoNothing();

    // Auto-create a moderation report so the team is notified.
    await db.insert(contentReports).values({
      reporterUserId: req.user!.id,
      reportedUserId: blockedUserId,
      messageId: messageId ?? null,
      conversationId: conversationId ?? null,
      reason: reason ?? "User blocked",
      details: `Block triggered by user ${req.user!.id} against user ${blockedUserId}.`,
      status: "open",
      source: "user_block",
    });

    req.log.info({ blockerId: req.user!.id, blockedUserId }, "User block + moderation event created");
    res.json({ blocked: true });
  } catch (err) {
    req.log.error({ err }, "Failed to block user");
    res.status(500).json({ error: "Failed to block user" });
  }
});

/** DELETE /blocks/:userId — unblock a user. */
router.delete("/blocks/:userId", requireAuth, async (req, res) => {
  const blockedUserId = parseInt(req.params["userId"] as string, 10);
  if (isNaN(blockedUserId)) {
    res.status(400).json({ error: "Invalid user ID" });
    return;
  }

  try {
    await db
      .delete(userBlocks)
      .where(
        and(
          eq(userBlocks.blockerUserId, req.user!.id),
          eq(userBlocks.blockedUserId, blockedUserId)
        )
      );
    res.json({ unblocked: true });
  } catch (err) {
    req.log.error({ err }, "Failed to unblock user");
    res.status(500).json({ error: "Failed to unblock user" });
  }
});

/**
 * Helper exported for use in message-send handlers.
 *
 * Returns true if either user has blocked the other, meaning messaging
 * between them must be rejected at the API level.
 */
export async function isBlocked(userIdA: number, userIdB: number): Promise<boolean> {
  const rows = await db
    .select()
    .from(userBlocks)
    .where(
      or(
        and(eq(userBlocks.blockerUserId, userIdA), eq(userBlocks.blockedUserId, userIdB)),
        and(eq(userBlocks.blockerUserId, userIdB), eq(userBlocks.blockedUserId, userIdA))
      )
    )
    .limit(1);
  return rows.length > 0;
}

export default router;
