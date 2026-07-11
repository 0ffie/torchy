import { Router } from "express";
import { z } from "zod";
import { db, pushDevices } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { requireAuth } from "../middleware/requireAuth";

const router = Router();

const RegisterDeviceSchema = z.object({
  pushToken: z.string().min(1),
  platform: z.enum(["ios", "android", "web"]),
});

router.post("/devices", requireAuth, async (req, res) => {
  const parsed = RegisterDeviceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid device data", details: parsed.error.issues });
    return;
  }

  const { pushToken, platform } = parsed.data;

  try {
    const existing = await db
      .select()
      .from(pushDevices)
      .where(eq(pushDevices.pushToken, pushToken))
      .limit(1);

    if (existing.length > 0) {
      await db
        .update(pushDevices)
        .set({ userId: req.user!.id, isActive: true, updatedAt: new Date() })
        .where(eq(pushDevices.pushToken, pushToken));
    } else {
      await db.insert(pushDevices).values({
        userId: req.user!.id,
        pushToken,
        platform,
        isActive: true,
      });
    }

    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Failed to register device");
    res.status(500).json({ error: "Failed to register device" });
  }
});

router.delete("/devices/:token", requireAuth, async (req, res) => {
  const token = req.params["token"] as string;

  try {
    await db
      .update(pushDevices)
      .set({ isActive: false, updatedAt: new Date() })
      .where(
        and(
          eq(pushDevices.pushToken, token),
          eq(pushDevices.userId, req.user!.id)
        )
      );
    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Failed to deregister device");
    res.status(500).json({ error: "Failed to deregister device" });
  }
});

export default router;
