import { Router } from "express";
import { z } from "zod";
import { db, chatConversations, chatMessages, businesses, jobs, offers, serviceRequests, users, userBlocks, userModerationStatus } from "@workspace/db";
import { eq, and, isNull, or } from "drizzle-orm";
import { filterContent } from "../lib/contentFilter";
import { requireAuth } from "../middleware/requireAuth";
import { createNotification } from "../lib/notifications";

const router = Router();

// Only allow URLs that were produced by our own upload endpoint.
// This prevents a malicious participant from sending an external URL that
// causes the recipient's client to leak its JWT to a third-party server.
const TRUSTED_FILE_URL = /^\/api\/files\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{2,6}$/i;

const SendMessageSchema = z.object({
  type: z.enum(["text", "image", "location", "audio"]).default("text"),
  body: z.string().max(4000).optional(),
  imageUrl: z.string().regex(TRUSTED_FILE_URL, "imageUrl must reference a file uploaded via /api/upload").optional(),
  audioUrl: z.string().regex(TRUSTED_FILE_URL, "audioUrl must reference a file uploaded via /api/upload").optional(),
  audioDurationMs: z.number().int().min(0).max(120_000).optional(),
  location: z.object({
    latitude: z.number(),
    longitude: z.number(),
    label: z.string().max(300),
  }).optional(),
}).superRefine((data, ctx) => {
  if (data.type === "text" && (!data.body || data.body.trim().length === 0)) {
    ctx.addIssue({ code: "custom", message: "Text messages require a body", path: ["body"] });
  }
  if (data.type === "image" && !data.imageUrl) {
    ctx.addIssue({ code: "custom", message: "Image messages require imageUrl", path: ["imageUrl"] });
  }
  if (data.type === "location" && !data.location) {
    ctx.addIssue({ code: "custom", message: "Location messages require location data", path: ["location"] });
  }
  if (data.type === "audio" && !data.audioUrl) {
    ctx.addIssue({ code: "custom", message: "Audio messages require audioUrl", path: ["audioUrl"] });
  }
});

async function resolveUserContext(userId: number, role: string): Promise<{ businessId: number | null; userId: number }> {
  if (role === "business") {
    const [biz] = await db.select().from(businesses).where(eq(businesses.ownerId, userId)).limit(1);
    return { businessId: biz?.id ?? null, userId };
  }
  return { businessId: null, userId };
}

/** Returns true if a block exists in either direction between two users. */
async function isBlockedBetween(userIdA: number, userIdB: number): Promise<boolean> {
  const rows = await db
    .select({ id: userBlocks.id })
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

/** Returns null if the sender can post, or an error message if suspended/banned. */
async function getSenderStatusError(userId: number): Promise<string | null> {
  const [row] = await db
    .select()
    .from(userModerationStatus)
    .where(eq(userModerationStatus.userId, userId))
    .limit(1);
  if (!row || row.status === "active") return null;
  return row.status === "banned"
    ? "Your account has been permanently banned and cannot send messages."
    : "Your account is suspended and cannot send messages.";
}

async function getOrCreateConversation(jobId: number, customerId: number, businessId: number) {
  const existing = await db
    .select()
    .from(chatConversations)
    .where(eq(chatConversations.jobId, jobId))
    .limit(1);
  if (existing.length > 0) return existing[0]!;

  const [created] = await db
    .insert(chatConversations)
    .values({ jobId, customerId, businessId })
    .returning();
  return created!;
}

async function getOrCreateOfferConversation(offerId: number, requestId: number, customerId: number, businessId: number) {
  const existing = await db
    .select()
    .from(chatConversations)
    .where(eq(chatConversations.offerId, offerId))
    .limit(1);
  if (existing.length > 0) return existing[0]!;

  const [created] = await db
    .insert(chatConversations)
    .values({ offerId, requestId, customerId, businessId })
    .returning();
  return created!;
}

function formatMessage(msg: typeof chatMessages.$inferSelect) {
  return {
    id: msg.id.toString(),
    conversationId: msg.conversationId.toString(),
    senderId: msg.senderId.toString(),
    senderRole: msg.senderRole,
    type: msg.type,
    body: msg.body,
    imageUrl: msg.imageUrl,
    audioUrl: msg.audioUrl,
    audioDurationMs: msg.audioDurationMs,
    locationLat: msg.locationLat,
    locationLng: msg.locationLng,
    locationLabel: msg.locationLabel,
    readAt: msg.readAt?.toISOString() ?? null,
    createdAt: msg.createdAt.toISOString(),
  };
}

function lastMessageText(msg: typeof chatMessages.$inferSelect | undefined): string | null {
  if (!msg) return null;
  if (msg.type === "image") return "📷 Photo";
  if (msg.type === "location") return "📍 Location";
  if (msg.type === "audio") return "🎤 Voice message";
  return msg.body ?? "";
}

router.get("/conversations", requireAuth, async (req, res) => {
  try {
    const { businessId } = await resolveUserContext(req.user!.id, req.user!.role);

    let convRows: (typeof chatConversations.$inferSelect)[];
    if (req.user!.role === "business") {
      if (!businessId) {
        res.json([]);
        return;
      }
      convRows = await db
        .select()
        .from(chatConversations)
        .where(eq(chatConversations.businessId, businessId));
    } else {
      convRows = await db
        .select()
        .from(chatConversations)
        .where(eq(chatConversations.customerId, req.user!.id));
    }

    const result = await Promise.all(
      convRows.map(async (conv) => {
        const allMessages = await db
          .select()
          .from(chatMessages)
          .where(eq(chatMessages.conversationId, conv.id));

        const lastMsg = allMessages.sort(
          (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
        )[0];

        const unreadCount = allMessages.filter(
          (m) => !m.readAt && m.senderId !== req.user!.id
        ).length;

        const [jobRow] = conv.jobId
          ? await db.select().from(jobs).where(eq(jobs.id, conv.jobId)).limit(1)
          : [];
        const resolvedRequestId = jobRow?.requestId ?? conv.requestId ?? null;
        const [requestRow] = resolvedRequestId
          ? await db.select().from(serviceRequests).where(eq(serviceRequests.id, resolvedRequestId)).limit(1)
          : [];
        const [bizRow] = await db.select().from(businesses).where(eq(businesses.id, conv.businessId)).limit(1);
        const [customerRow] = await db.select().from(users).where(eq(users.id, conv.customerId)).limit(1);

        const isCustomer = req.user!.role === "customer";
        const otherName = isCustomer ? (bizRow?.name ?? "Provider") : (customerRow?.name ?? "Customer");
        const initials = otherName
          .split(" ")
          .map((w) => w[0] ?? "")
          .join("")
          .toUpperCase()
          .slice(0, 2);

        return {
          id: conv.id.toString(),
          jobId: conv.jobId?.toString() ?? null,
          offerId: conv.offerId?.toString() ?? null,
          requestId: conv.requestId?.toString() ?? null,
          otherPartyId: isCustomer ? conv.businessId.toString() : conv.customerId.toString(),
          otherPartyName: otherName,
          otherPartyInitials: initials,
          serviceCategory: requestRow?.category ?? "Service",
          lastMessage: lastMessageText(lastMsg),
          lastMessageAt: lastMsg?.createdAt.toISOString() ?? null,
          unreadCount,
          isVerified: false,
          createdAt: conv.createdAt.toISOString(),
        };
      })
    );

    res.json(result.sort((a, b) => {
      const aTime = new Date(a.lastMessageAt ?? a.createdAt).getTime();
      const bTime = new Date(b.lastMessageAt ?? b.createdAt).getTime();
      return bTime - aTime;
    }));
  } catch (err) {
    req.log.error({ err }, "Failed to list conversations");
    res.status(500).json({ error: "Failed to list conversations" });
  }
});

router.get("/jobs/:jobId/messages", requireAuth, async (req, res) => {
  const jobId = parseInt(req.params["jobId"] as string, 10);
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

    const { businessId } = await resolveUserContext(req.user!.id, req.user!.role);

    const isCustomer = req.user!.role === "customer" && job.customerId === req.user!.id;
    const isBusiness = req.user!.role === "business" && businessId !== null && job.businessId === businessId;

    if (!isCustomer && !isBusiness) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    const conv = await getOrCreateConversation(jobId, job.customerId, job.businessId);

    await db
      .update(chatMessages)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(chatMessages.conversationId, conv.id),
          isNull(chatMessages.readAt),
          eq(chatMessages.senderRole, req.user!.role === "customer" ? "business" : "customer")
        )
      );

    const msgs = await db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.conversationId, conv.id));

    res.json(msgs.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).map(formatMessage));
  } catch (err) {
    req.log.error({ err }, "Failed to fetch messages");
    res.status(500).json({ error: "Failed to fetch messages" });
  }
});

router.post("/jobs/:jobId/messages", requireAuth, async (req, res) => {
  const jobId = parseInt(req.params["jobId"] as string, 10);
  if (isNaN(jobId)) {
    res.status(400).json({ error: "Invalid job ID" });
    return;
  }

  const parsed = SendMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid message", details: parsed.error.issues });
    return;
  }

  try {
    const [job] = await db.select().from(jobs).where(eq(jobs.id, jobId)).limit(1);
    if (!job) {
      res.status(404).json({ error: "Job not found" });
      return;
    }

    const { businessId } = await resolveUserContext(req.user!.id, req.user!.role);
    const isCustomer = req.user!.role === "customer" && job.customerId === req.user!.id;
    const isBusiness = req.user!.role === "business" && businessId !== null && job.businessId === businessId;

    if (!isCustomer && !isBusiness) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    // ── UGC safety checks ────────────────────────────────────────────────────
    const statusError = await getSenderStatusError(req.user!.id);
    if (statusError) { res.status(403).json({ error: statusError }); return; }

    // Resolve the other party's user ID for block check
    const [jobBizRow] = await db.select().from(businesses).where(eq(businesses.id, job.businessId)).limit(1);
    const otherUserId = isCustomer ? (jobBizRow?.ownerId ?? null) : job.customerId;
    if (otherUserId && await isBlockedBetween(req.user!.id, otherUserId)) {
      res.status(403).json({ error: "Cannot send messages to this user." });
      return;
    }

    const { type, body, imageUrl, audioUrl, audioDurationMs, location } = parsed.data;

    if (type === "text" && body) {
      const filterResult = filterContent(body);
      if ("blocked" in filterResult) {
        res.status(422).json({ error: filterResult.userMessage });
        return;
      }
    }
    // ─────────────────────────────────────────────────────────────────────────

    const conv = await getOrCreateConversation(jobId, job.customerId, job.businessId);

    const [inserted] = await db
      .insert(chatMessages)
      .values({
        conversationId: conv.id,
        senderId: req.user!.id,
        senderRole: req.user!.role as "customer" | "business",
        type,
        body: body ?? null,
        imageUrl: imageUrl ?? null,
        audioUrl: audioUrl ?? null,
        audioDurationMs: audioDurationMs ?? null,
        locationLat: location ? location.latitude.toString() : null,
        locationLng: location ? location.longitude.toString() : null,
        locationLabel: location?.label ?? null,
      })
      .returning();

    const [senderInfo] = await db.select().from(users).where(eq(users.id, req.user!.id)).limit(1);
    const senderName = senderInfo?.name ?? (isCustomer ? "Customer" : "Provider");

    const notifBody =
      type === "image" ? `${senderName} sent you a photo.`
      : type === "location" ? `${senderName} shared a location.`
      : type === "audio" ? `${senderName} sent you a voice message.`
      : (body ?? "").slice(0, 100);

    const notifTitle = `New message from ${senderName}`;
    const notifData = { jobId: jobId.toString(), conversationId: conv.id.toString() };

    const recipientId = isCustomer ? null : job.customerId;
    if (recipientId) {
      await createNotification(recipientId, "new_message", notifTitle, notifBody, notifData);
    } else {
      const [bizRow] = await db.select().from(businesses).where(eq(businesses.id, job.businessId)).limit(1);
      if (bizRow) {
        await createNotification(bizRow.ownerId, "new_message", notifTitle, notifBody, notifData);
      }
    }

    res.status(201).json(formatMessage(inserted!));
  } catch (err) {
    req.log.error({ err }, "Failed to send message");
    res.status(500).json({ error: "Failed to send message" });
  }
});

// ── Stable conversationId-based routes (used by all clients) ─────────────

router.get("/conversations/:conversationId/messages", requireAuth, async (req, res) => {
  const conversationId = parseInt(req.params["conversationId"] as string, 10);
  if (isNaN(conversationId)) {
    res.status(400).json({ error: "Invalid conversation ID" });
    return;
  }

  try {
    const [conv] = await db
      .select()
      .from(chatConversations)
      .where(eq(chatConversations.id, conversationId))
      .limit(1);

    if (!conv) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }

    const [business] = await db
      .select()
      .from(businesses)
      .where(eq(businesses.id, conv.businessId))
      .limit(1);

    const isCustomer = conv.customerId === req.user!.id;
    const isBusiness = business?.ownerId === req.user!.id;

    if (!isCustomer && !isBusiness) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    await db
      .update(chatMessages)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(chatMessages.conversationId, conv.id),
          isNull(chatMessages.readAt),
          eq(chatMessages.senderRole, isCustomer ? "business" : "customer")
        )
      );

    const msgs = await db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.conversationId, conv.id));

    res.json(msgs.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).map(formatMessage));
  } catch (err) {
    req.log.error({ err }, "Failed to fetch conversation messages");
    res.status(500).json({ error: "Failed to fetch conversation messages" });
  }
});

router.post("/conversations/:conversationId/messages", requireAuth, async (req, res) => {
  const conversationId = parseInt(req.params["conversationId"] as string, 10);
  if (isNaN(conversationId)) {
    res.status(400).json({ error: "Invalid conversation ID" });
    return;
  }

  const parsed = SendMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid message", details: parsed.error.issues });
    return;
  }

  try {
    const [conv] = await db
      .select()
      .from(chatConversations)
      .where(eq(chatConversations.id, conversationId))
      .limit(1);

    if (!conv) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }

    const [business] = await db
      .select()
      .from(businesses)
      .where(eq(businesses.id, conv.businessId))
      .limit(1);

    const isCustomer = conv.customerId === req.user!.id;
    const isBusiness = business?.ownerId === req.user!.id;

    if (!isCustomer && !isBusiness) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    // ── UGC safety checks ────────────────────────────────────────────────────
    const convStatusError = await getSenderStatusError(req.user!.id);
    if (convStatusError) { res.status(403).json({ error: convStatusError }); return; }

    const convOtherUserId = isCustomer ? (business?.ownerId ?? null) : conv.customerId;
    if (convOtherUserId && await isBlockedBetween(req.user!.id, convOtherUserId)) {
      res.status(403).json({ error: "Cannot send messages to this user." });
      return;
    }

    const { type, body, imageUrl, audioUrl, audioDurationMs, location } = parsed.data;

    if (type === "text" && body) {
      const convFilterResult = filterContent(body);
      if ("blocked" in convFilterResult) {
        res.status(422).json({ error: convFilterResult.userMessage });
        return;
      }
    }
    // ─────────────────────────────────────────────────────────────────────────

    const [inserted] = await db
      .insert(chatMessages)
      .values({
        conversationId: conv.id,
        senderId: req.user!.id,
        senderRole: isCustomer ? "customer" : "business",
        type,
        body: body ?? null,
        imageUrl: imageUrl ?? null,
        audioUrl: audioUrl ?? null,
        audioDurationMs: audioDurationMs ?? null,
        locationLat: location ? location.latitude.toString() : null,
        locationLng: location ? location.longitude.toString() : null,
        locationLabel: location?.label ?? null,
      })
      .returning();

    const [senderInfo] = await db.select().from(users).where(eq(users.id, req.user!.id)).limit(1);
    const senderName = senderInfo?.name ?? (isCustomer ? "Customer" : "Provider");

    const notifBody =
      type === "image" ? `${senderName} sent you a photo.`
      : type === "location" ? `${senderName} shared a location.`
      : type === "audio" ? `${senderName} sent you a voice message.`
      : (body ?? "").slice(0, 100);
    const notifTitle = `New message from ${senderName}`;
    const notifData = { conversationId: conv.id.toString() };

    if (isCustomer) {
      if (business) {
        await createNotification(business.ownerId, "new_message", notifTitle, notifBody, notifData);
      }
    } else {
      await createNotification(conv.customerId, "new_message", notifTitle, notifBody, notifData);
    }

    res.status(201).json(formatMessage(inserted!));
  } catch (err) {
    req.log.error({ err }, "Failed to send conversation message");
    res.status(500).json({ error: "Failed to send conversation message" });
  }
});

// ── Pre-acceptance offer-based chat ────────────────────────────────────────

router.get("/offers/:offerId/messages", requireAuth, async (req, res) => {
  const offerId = parseInt(req.params["offerId"] as string, 10);
  if (isNaN(offerId)) {
    res.status(400).json({ error: "Invalid offer ID" });
    return;
  }

  try {
    const [offer] = await db.select().from(offers).where(eq(offers.id, offerId)).limit(1);
    if (!offer) {
      res.status(404).json({ error: "Offer not found" });
      return;
    }

    const [request] = await db.select().from(serviceRequests).where(eq(serviceRequests.id, offer.requestId)).limit(1);
    if (!request) {
      res.status(404).json({ error: "Request not found" });
      return;
    }

    const { businessId } = await resolveUserContext(req.user!.id, req.user!.role);

    const isCustomer = req.user!.role === "customer" && request.customerId === req.user!.id;
    const isBusiness = req.user!.role === "business" && businessId !== null && offer.businessId === businessId;

    if (!isCustomer && !isBusiness) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    const conv = await getOrCreateOfferConversation(offerId, offer.requestId, request.customerId, offer.businessId);

    await db
      .update(chatMessages)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(chatMessages.conversationId, conv.id),
          isNull(chatMessages.readAt),
          eq(chatMessages.senderRole, req.user!.role === "customer" ? "business" : "customer")
        )
      );

    const msgs = await db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.conversationId, conv.id));

    res.json(msgs.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).map(formatMessage));
  } catch (err) {
    req.log.error({ err }, "Failed to fetch offer messages");
    res.status(500).json({ error: "Failed to fetch offer messages" });
  }
});

router.post("/offers/:offerId/messages", requireAuth, async (req, res) => {
  const offerId = parseInt(req.params["offerId"] as string, 10);
  if (isNaN(offerId)) {
    res.status(400).json({ error: "Invalid offer ID" });
    return;
  }

  const parsed = SendMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid message", details: parsed.error.issues });
    return;
  }

  try {
    const [offer] = await db.select().from(offers).where(eq(offers.id, offerId)).limit(1);
    if (!offer) {
      res.status(404).json({ error: "Offer not found" });
      return;
    }

    const [request] = await db.select().from(serviceRequests).where(eq(serviceRequests.id, offer.requestId)).limit(1);
    if (!request) {
      res.status(404).json({ error: "Request not found" });
      return;
    }

    const { businessId } = await resolveUserContext(req.user!.id, req.user!.role);
    const isCustomer = req.user!.role === "customer" && request.customerId === req.user!.id;
    const isBusiness = req.user!.role === "business" && businessId !== null && offer.businessId === businessId;

    if (!isCustomer && !isBusiness) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    // ── UGC safety checks ────────────────────────────────────────────────────
    const offerStatusError = await getSenderStatusError(req.user!.id);
    if (offerStatusError) { res.status(403).json({ error: offerStatusError }); return; }

    const [offerBizRow] = await db.select().from(businesses).where(eq(businesses.id, offer.businessId)).limit(1);
    const offerOtherUserId = isCustomer ? (offerBizRow?.ownerId ?? null) : request.customerId;
    if (offerOtherUserId && await isBlockedBetween(req.user!.id, offerOtherUserId)) {
      res.status(403).json({ error: "Cannot send messages to this user." });
      return;
    }

    const conv = await getOrCreateOfferConversation(offerId, offer.requestId, request.customerId, offer.businessId);

    const { type, body, imageUrl, audioUrl, audioDurationMs, location } = parsed.data;

    if (type === "text" && body) {
      const offerFilterResult = filterContent(body);
      if ("blocked" in offerFilterResult) {
        res.status(422).json({ error: offerFilterResult.userMessage });
        return;
      }
    }
    // ─────────────────────────────────────────────────────────────────────────

    const [inserted] = await db
      .insert(chatMessages)
      .values({
        conversationId: conv.id,
        senderId: req.user!.id,
        senderRole: req.user!.role as "customer" | "business",
        type,
        body: body ?? null,
        imageUrl: imageUrl ?? null,
        audioUrl: audioUrl ?? null,
        audioDurationMs: audioDurationMs ?? null,
        locationLat: location ? location.latitude.toString() : null,
        locationLng: location ? location.longitude.toString() : null,
        locationLabel: location?.label ?? null,
      })
      .returning();

    const [senderInfo] = await db.select().from(users).where(eq(users.id, req.user!.id)).limit(1);
    const senderName = senderInfo?.name ?? (isCustomer ? "Customer" : "Provider");

    const notifBody =
      type === "image" ? `${senderName} sent you a photo.`
      : type === "location" ? `${senderName} shared a location.`
      : type === "audio" ? `${senderName} sent you a voice message.`
      : (body ?? "").slice(0, 100);

    const notifTitle = `New message from ${senderName}`;
    const notifData = { offerId: offerId.toString(), conversationId: conv.id.toString() };

    if (isCustomer) {
      const [bizRow] = await db.select().from(businesses).where(eq(businesses.id, offer.businessId)).limit(1);
      if (bizRow) {
        await createNotification(bizRow.ownerId, "new_message", notifTitle, notifBody, notifData);
      }
    } else {
      await createNotification(request.customerId, "new_message", notifTitle, notifBody, notifData);
    }

    res.status(201).json(formatMessage(inserted!));
  } catch (err) {
    req.log.error({ err }, "Failed to send offer message");
    res.status(500).json({ error: "Failed to send offer message" });
  }
});

export default router;
