import { Router } from "express";
import multer from "multer";
import { openai } from "@workspace/integrations-openai-ai-server";
import { z } from "zod";
import { requireAuth } from "../middleware/requireAuth";

const router = Router();

// ── Chat completion (request analysis) ───────────────────────────────────────

const AnalyzeRequestSchema = z.object({
  message: z.string().min(1),
  location: z.string().optional(),
});

router.post("/ai/analyze", async (req, res) => {
  const parsed = AnalyzeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const { message, location } = parsed.data;

  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-5.4-mini",
      max_completion_tokens: 512,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `You are Torchy's AI request classifier. Analyze the customer's service request and return structured metadata only.

LANGUAGE & DIALECT HANDLING:
- The user may write or speak in any language: English, French, Spanish, Arabic, or others.
- Arabic input may be in any dialect: Gulf/Khaleeji, Levantine, Egyptian, Moroccan/Darija, or Modern Standard Arabic. Treat all Arabic variants identically — classify the service type regardless of dialect.
- If the input is spoken/transcribed text, it may contain disfluencies, repetitions, or informal phrasing. Extract the intent, not the literal wording.
- The serviceType and summary must always be returned in English regardless of the input language.
- The followUpQuestion, if not null, should be returned in the same language as the user's input.

Return a JSON object with this EXACT structure (no extra fields, no offers array):
{
  "serviceType": "string — one of: Plumbing, Electrical, Cleaning, Car Repair, Towing, Moving, Pest Control, Locksmith, HVAC, Handyman, Doctor, Dentist, Lawyer, Tutor, Photography, Catering, Landscaping, IT Support, Roofing, Appliance Repair, Pet Services, Beauty, Delivery, Home Renovation, General Service",
  "urgency": "low" | "medium" | "high" | "emergency",
  "summary": "1–2 sentence concise job description suitable for showing to businesses (professional tone, no customer name)",
  "followUpQuestion": "string or null — only ask if critical information is completely missing and cannot be inferred; null in most cases"
}

Do NOT generate businesses, offers, prices, ratings, or any other data.
Do NOT include an offers array.
Location context (for service type inference only): ${location ?? "not provided"}.
Do not include any text outside the JSON object.`,
        },
        {
          role: "user",
          content: message,
        },
      ],
    });

    const content = completion.choices[0]?.message?.content;
    if (!content) {
      res.status(500).json({ error: "No response from AI" });
      return;
    }

    const result = JSON.parse(content);
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "AI analysis failed");
    res.status(500).json({ error: "AI analysis failed. Please try again." });
  }
});

// ── Audio transcription (speech-to-text via Whisper) ─────────────────────────

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB — Whisper limit
  fileFilter: (_req, file, cb) => {
    // Accept any audio/* MIME type plus common container types
    const ok =
      file.mimetype.startsWith("audio/") ||
      file.mimetype === "video/mp4" || // iOS sometimes reports m4a as video/mp4
      file.mimetype === "application/octet-stream";
    cb(null, ok);
  },
});

router.post("/ai/transcribe", requireAuth, audioUpload.single("audio"), async (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: "No audio file provided" });
    return;
  }

  // Detect extension from MIME type; default to m4a (iOS/Android expo-av output)
  const mimeType = req.file.mimetype || "audio/m4a";
  let ext = "m4a";
  if (mimeType.includes("wav"))  ext = "wav";
  else if (mimeType.includes("mp3") || mimeType.includes("mpeg")) ext = "mp3";
  else if (mimeType.includes("webm")) ext = "webm";
  else if (mimeType.includes("ogg"))  ext = "ogg";

  // Optional ISO-639-1 language hint (improves accuracy; omit to auto-detect)
  const language = typeof req.query["language"] === "string" && req.query["language"].length === 2
    ? req.query["language"]
    : undefined;

  try {
    // Node.js 24+ has a global File class accepted by the OpenAI SDK.
    // Slice to a plain ArrayBuffer to satisfy TypeScript's BlobPart type (Buffer has
    // ArrayBufferLike which can be SharedArrayBuffer — slice returns ArrayBuffer).
    const ab = req.file.buffer.buffer.slice(
      req.file.buffer.byteOffset,
      req.file.buffer.byteOffset + req.file.buffer.byteLength,
    ) as ArrayBuffer;
    const audioFile = new File([ab], `recording.${ext}`, { type: mimeType });

    const result = await openai.audio.transcriptions.create({
      file: audioFile as Parameters<typeof openai.audio.transcriptions.create>[0]["file"],
      model: "gpt-4o-mini-transcribe",
      ...(language ? { language } : {}),
    });

    req.log.info({ chars: result.text.length, language }, "Audio transcribed");
    res.json({ transcript: result.text });
  } catch (err) {
    req.log.error({ err }, "Audio transcription failed");
    res.status(500).json({ error: "Transcription failed. Please try again." });
  }
});

export default router;
