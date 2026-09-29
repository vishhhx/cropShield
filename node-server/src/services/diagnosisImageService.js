import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import fetch from "node-fetch";
import { toFile } from "openai/uploads";

export async function generateDiagnosisImage({
  openai,
  imagePath,
  diagnosis,
  prediction,
  selectedField,
  outputDirectory,
  publicBaseUrl,
}) {
  if (!openai) {
    throw new Error("OpenAI image generation requires OPENAI_API_KEY.");
  }

  const crop = selectedField?.crop || "the identified crop";
  const extension = path.extname(imagePath).toLowerCase();
  const mimeType =
    extension === ".png"
      ? "image/png"
      : extension === ".webp"
        ? "image/webp"
        : "image/jpeg";
  const prompt = [
    "Edit the uploaded crop-leaf photograph itself; do not replace it with a new illustration.",
    `Inspect the ${crop} leaf and mark every visible symptom relevant to ${diagnosis.diagnosis_name}.`,
    "Draw precise, thin arrows or circles directly over the affected areas and add short labels such as lesion, yellowing, curling, mildew, or necrosis only where visibly supported by the photo.",
    "Preserve the original leaf, camera perspective, colors, and background. Do not invent symptoms, add a different leaf, add people, or add treatment instructions.",
    "Return one clearly marked educational copy of the uploaded photo.",
  ].join(" ");

  const response = await openai.images.edit({
    model: process.env.OPENAI_IMAGE_MODEL || "gpt-image-1",
    image: await toFile(
      fs.createReadStream(imagePath),
      path.basename(imagePath),
      { type: mimeType },
    ),
    prompt,
    size: process.env.OPENAI_IMAGE_SIZE || "1024x1024",
    quality: process.env.OPENAI_IMAGE_QUALITY || "medium",
  });

  const image = response.data?.[0];
  if (!image?.b64_json && !image?.url) {
    throw new Error("OpenAI did not return a generated diagnosis image.");
  }

  if (image.b64_json) {
    await fs.promises.mkdir(outputDirectory, { recursive: true });
    const filename = `${randomUUID()}.png`;
    await fs.promises.writeFile(
      path.join(outputDirectory, filename),
      Buffer.from(image.b64_json, "base64"),
    );
    return {
      url: `${publicBaseUrl}/generated-diagnosis/${filename}`,
      source: "OpenAI image generation",
      prompt,
    };
  }

  const imageResponse = await fetch(image.url);
  if (!imageResponse.ok) {
    throw new Error("The generated diagnosis image could not be downloaded.");
  }
  await fs.promises.mkdir(outputDirectory, { recursive: true });
  const filename = `${randomUUID()}.png`;
  await fs.promises.writeFile(
    path.join(outputDirectory, filename),
    Buffer.from(await imageResponse.arrayBuffer()),
  );

  return {
    url: `${publicBaseUrl}/generated-diagnosis/${filename}`,
    source: "OpenAI image generation",
    prompt,
  };
}
