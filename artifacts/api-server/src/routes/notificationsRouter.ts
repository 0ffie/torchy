import { Router } from "express";
import { db, notifications } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "../middleware/requireAuth";

const router = Router();

function formatNotification(n: typeof notifications.$inferSelect) {
  return {
    id: n.id.toString(),
    type: n.type,
    title: n.title,
    body: n.body,
    data: n.data ?? null,
    isRead: n.readAt !== null,
    readAt: n.readAt?.toISOString() ?? null,
    createdAt: n.createdAt.toISOString(),
  };
}

router.get("/notifications", requireAuth, async (req, res) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.user!.id));

    const sorted = rows.sort((a, b) => {
      if (!a.readAt && b.readAt) return -1;
      if (a.readAt && !b.readAt) return 1;
      return b.createdAt.getTime() - a.createdAt.getTime();
    });

    res.json(sorted.map(formatNotification));
  } catch (err) {
    req.log.error({ err }, "Failed to fetch notifications");
    res.status(500).json({ error: "Failed to fetch notifications" });
  }
});

router.post("/notifications/read-all", requireAuth, async (req, res) => {
  try {
    await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.userId, req.user!.id)));

    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Failed to mark all notifications read");
    res.status(500).json({ error: "Failed to mark all notifications read" });
  }
});

router.post("/notifications/:id/read", requireAuth, async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid notification ID" });
    return;
  }

  try {
    const [notif] = await db
      .select()
      .from(notifications)
      .where(eq(notifications.id, id))
      .limit(1);

    if (!notif) {
      res.status(404).json({ error: "Notification not found" });
      return;
    }

    if (notif.userId !== req.user!.id) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    await db.update(notifications).set({ readAt: new Date() }).where(eq(notifications.id, id));

    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Failed to mark notification read");
    res.status(500).json({ error: "Failed to mark notification read" });
  }
});

export default router;
