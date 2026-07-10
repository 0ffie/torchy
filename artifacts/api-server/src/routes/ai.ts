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
      max_completion_tokens: 1024,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `You are Torchy's AI matching engine. Analyze service requests and generate realistic local business offers.

Return a JSON object with this EXACT structure (no extra fields):
{
  "serviceType": "string (e.g., Plumbing, Electrical, Cleaning, Car Repair, Towing, Moving, Pest Control, Locksmith, HVAC, Handyman, Doctor, Dentist, Lawyer, Tutor, Photography, Catering, Landscaping, IT Support, Roofing, Appliance Repair, Pet Services, Beauty, Delivery, Home Renovation)",
  "urgency": "low" | "medium" | "high" | "emergency",
  "summary": "1-2 sentence concise job description for businesses (professional tone)",
  "followUpQuestion": "string or null (ONLY ask if truly critical info is completely missing, null most of the time)",
  "offers": [
    {
      "id": "unique short string like 'offer_1'",
      "businessName": "realistic local business name with city feel",
      "price": number (realistic USD price for the service),
      "etaMinutes": number (realistic ETA: emergency=10-30, high=20-60, medium=60-240, low=240-1440),
      "rating": number (4.1 to 4.9, one decimal),
      "reviewCount": number (15 to 450),
      "message": "1-2 sentence personalized offer from the business owner",
      "isVerified": boolean (70% true)
    }
  ]
}

Generate exactly 4 offers. Vary prices by 20-40%, vary ETAs realistically.
Emergency urgency means faster ETAs (10-30 min) and premium pricing (+30%).
Make business names feel local and real. Location: ${location ?? "nearby area"}.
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
