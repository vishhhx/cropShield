import fs from "fs";
import path from "path";

const MIN_CONFIDENCE = 0.8;

const mimeTypesByExtension = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

const validatorInstructions = `You are an input gate for a crop-leaf disease scanner.
Inspect the image conservatively. Accept only when the primary visible subject is
a real crop leaf or a clear plant part containing a leaf surface that could show
disease symptoms. Reject animals, people, hands, tools, soil-only photos, sky,
buildings, food, screenshots, drawings, and unrelated objects. Do not accept a
green object merely because it is green. If there is no clear leaf, or the leaf
is too small or obscured to inspect, mark it uncertain.

Return ONLY JSON with exactly these fields:
{
  "subject": "crop_leaf" | "non_plant" | "plant_without_inspectable_leaf" | "uncertain",
  "confidence": number from 0 to 1,
  "reason": "short, farmer-friendly explanation",
  "crop_match": "matches" | "does_not_match" | "uncertain" | "not_checked",
  "visual_crop": "short crop name if visible, otherwise empty string"
}`;

const plantValidationSchema = {
  type: "object",
  properties: {
    subject: {
      type: "string",
      enum: [
        "crop_leaf",
        "non_plant",
        "plant_without_inspectable_leaf",
        "uncertain",
      ],
    },
    confidence: { type: "number", minimum: 0, maximum: 1 },
    reason: { type: "string" },
    crop_match: {
      type: "string",
      enum: ["matches", "does_not_match", "uncertain", "not_checked"],
    },
    visual_crop: { type: "string" },
  },
  required: ["subject", "confidence", "reason", "crop_match", "visual_crop"],
  additionalProperties: false,
};

function fallbackMessage(subject) {
  if (subject === "plant_without_inspectable_leaf") {
    return "Please take a close photo of one leaf so we can inspect it for disease symptoms.";
  }
  if (subject === "non_plant") {
    return "This does not look like a crop leaf. Please upload a clear photo of one crop leaf.";
  }
  return "We could not clearly verify a crop leaf. Please retake a close, well-lit leaf photo.";
}

export function parsePlantValidation(outputText) {
  let parsed;
  try {
    parsed = JSON.parse(outputText);
  } catch {
    throw new Error("Plant validation returned an invalid response.");
  }

  const validSubjects = new Set([
    "crop_leaf",
    "non_plant",
    "plant_without_inspectable_leaf",
    "uncertain",
  ]);
  const validCropMatches = new Set([
    "matches",
    "does_not_match",
    "uncertain",
    "not_checked",
  ]);
  if (
    !validSubjects.has(parsed.subject) ||
    typeof parsed.confidence !== "number" ||
    !validCropMatches.has(parsed.crop_match)
  ) {
    throw new Error("Plant validation returned an incomplete response.");
  }

  const confidence = Math.max(0, Math.min(1, parsed.confidence));
  const hasCropMismatch = parsed.crop_match === "does_not_match";
  const accepted =
    parsed.subject === "crop_leaf" &&
    confidence >= MIN_CONFIDENCE &&
    !hasCropMismatch;
  return {
    status: accepted
      ? "accepted"
      : hasCropMismatch
        ? "confirm_field_crop"
        : "retake_leaf_photo",
    accepted,
    subject: parsed.subject,
    confidence,
    crop_match: parsed.crop_match,
    visual_crop:
      typeof parsed.visual_crop === "string" ? parsed.visual_crop.trim() : "",
    message: accepted
      ? "A crop leaf was confirmed for disease analysis."
      : hasCropMismatch
        ? `This leaf may be ${parsed.visual_crop || "from a different crop"}, not the crop selected for this field. Choose the correct field or retake the photo.`
      : typeof parsed.reason === "string" && parsed.reason.trim()
        ? parsed.reason.trim()
        : fallbackMessage(parsed.subject),
  };
}

export async function validatePlantLeafImage({ openai, imagePath, expectedCrop = "" }) {
  if (!openai) {
    throw new Error("Plant validation requires OPENAI_API_KEY to be configured.");
  }

  const extension = path.extname(imagePath).toLowerCase();
  const mimeType = mimeTypesByExtension[extension];
  if (!mimeType) {
    throw new Error("The uploaded image format is not supported for plant validation.");
  }

  const base64Image = await fs.promises.readFile(imagePath, "base64");
  const cropContext = expectedCrop.trim()
    ? `The farmer selected this field crop: "${expectedCrop.trim()}". Set crop_match to "matches" only when the visible leaf plausibly belongs to that crop, "does_not_match" when it clearly does not, or "uncertain" when the crop cannot be determined from the image.`
    : 'No field crop was selected. Set crop_match to "not_checked".';
  const response = await openai.responses.create({
    model:
      process.env.OPENAI_VISION_MODEL ||
      process.env.OPENAI_MODEL ||
      "gpt-4o-mini",
    input: [
      {
        role: "user",
        content: [
          { type: "input_text", text: `${validatorInstructions}\n\n${cropContext}` },
          {
            type: "input_image",
            image_url: `data:${mimeType};base64,${base64Image}`,
            detail: "low",
          },
        ],
      },
    ],
    text: {
      format: {
        type: "json_schema",
        name: "crop_leaf_validation",
        strict: true,
        schema: plantValidationSchema,
      },
    },
  });

  return parsePlantValidation(response.output_text);
}
