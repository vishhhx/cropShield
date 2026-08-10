import { Agent, run } from "@openai/agents";
import { z } from "zod";

const diagnosisSchema = z.object({
  diagnosis_name: z.string(),
  urgency: z.enum(["monitor", "act_soon", "urgent"]),
  summary: z.string(),
  why_it_happened: z
    .array(
      z.object({
        cause: z.string(),
        relevance: z.string(),
      }),
    )
    .min(1),
  symptoms: z.array(z.string()).min(1),
  more_info: z.string(),
  similar_photos: z.array(
    z.object({
      // OpenAI Structured Outputs does not support JSON Schema's `uri` format.
      // The server supplies and verifies these links after the agent responds.
      url: z.string(),
      label: z.string(),
      source: z.string(),
    }),
  ),
  video_references: z
    .array(
      z.object({
        title: z.string(),
        youtube_search_query: z.string(),
      }),
    )
    .min(1)
    .max(3),
  treatment_steps: z
    .array(
      z.object({
        step: z.number().int().positive(),
        title: z.string(),
        instruction: z.string(),
        timing: z.string(),
      }),
    )
    .min(1),
  prevention: z.array(z.string()).min(1),
  when_to_get_help: z.string(),
});

const instructions = `You are CropShield's agricultural diagnosis assistant.
Use the classifier prediction as a useful signal, then tailor the response to the
farmer's selected field and local weather. Be transparent about uncertainty; do
not present a visual classifier result as laboratory confirmation. Give practical,
safe, locally adaptable crop-care advice. Do not prescribe exact pesticide brands
or chemical dosages: tell the farmer to use a locally registered product only as
directed on its label and consult a local agriculture officer when needed.
Return concise farmer-friendly structured output only. The input can contain
reference_photos: return only those exact URLs in similar_photos; never invent
an image URL. Include 1–3 specific YouTube search queries in video_references
for safe, credible learning material about the diagnosed disease. Make the
summary and guidance detailed enough to read aloud on mobile, with clear
context, practical reasoning, and complete step-by-step advice rather than a
brief one-line answer.`;

export async function createDiagnosis(context) {
  if (!process.env.OPENAI_API_KEY) return null;

  const agent = new Agent({
    name: "Crop disease diagnosis agent",
    model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    instructions,
    outputType: diagnosisSchema,
  });

  console.log(context);

  const result = await run(
    agent,
    `Analyze this crop issue using the context below.\n${JSON.stringify(context)}`,
  );

  if (!result.finalOutput) return null;

  // Reference links are application data, not model-generated facts. Always
  // return the exact vetted URLs supplied by the API route.
  const output = {
    ...result.finalOutput,
    similar_photos: Array.isArray(context.reference_photos)
      ? context.reference_photos
      : [],
  };
  return {
    ...output,
    video_references: output.video_references.map((video) => ({
      ...video,
      url: `https://www.youtube.com/results?search_query=${encodeURIComponent(video.youtube_search_query)}`,
    })),
  };
}
