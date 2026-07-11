import { Router } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";
import { z } from "zod";

const router = Router();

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

export default router;
