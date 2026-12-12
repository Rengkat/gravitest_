import { apiClient, extractErrorMessage, HttpError } from "@/lib/api/client";

/**
 * Answers to theory/practical parts can be images: a photo of handwritten work, or a drawing exported from the
 * Whiteboard / Graph Sheet / Construction canvases (all arrive here as base64 data URLs). The AI grader needs a
 * real URL it can download, so each image is uploaded to the student answer-image endpoint first.
 *
 * Failures are THROWN with a readable message. They used to be swallowed (returning null), which sent the part
 * to the grader with no text and no image — the student was told "No answer was provided" for work they had
 * actually done.
 */

/** Largest side we send. Handwriting stays legible at this size and a phone photo drops from ~6MB to well under 1MB. */
const MAX_SIDE = 1800;
/** Images at or under this size and dimension are uploaded exactly as the student made them. */
const KEEP_AS_IS_BYTES = 1.5 * 1024 * 1024;
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];

export const ANSWER_IMAGE_ACCEPT = ACCEPTED.join(",");

function fail(message: string): never {
  throw new HttpError(message, 400);
}

async function downscaleIfNeeded(blob: Blob): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    // e.g. HEIC from an iPhone set to "High Efficiency": the browser cannot decode it.
    return fail("This image format isn't supported. Please use a JPG, PNG or WebP picture.");
  }
  const longest = Math.max(bitmap.width, bitmap.height);
  if (blob.size <= KEEP_AS_IS_BYTES && longest <= MAX_SIDE) {
    bitmap.close();
    return blob;
  }
  const scale = Math.min(1, MAX_SIDE / longest);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return blob; // cannot resize here; let the server decide
  }
  ctx.fillStyle = "#ffffff"; // JPEG has no transparency
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const out = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85),
  );
  return out ?? blob;
}

/** Uploads one answer image (a data URL) and returns the URL the grader will read. Throws a student-readable error. */
export async function uploadDiagramDataUrl(dataUrl: string, label: string): Promise<string> {
  if (!dataUrl.startsWith("data:image")) {
    return fail("Only picture files (JPG, PNG or WebP) can be graded. PDFs are not supported yet.");
  }
  try {
    const original = await (await fetch(dataUrl)).blob();
    if (original.type && !ACCEPTED.includes(original.type)) {
      return fail("This image format isn't supported. Please use a JPG, PNG or WebP picture.");
    }
    const blob = await downscaleIfNeeded(original);
    const ext = blob.type === "image/jpeg" ? "jpg" : blob.type === "image/webp" ? "webp" : "png";
    const form = new FormData();
    form.append("file", new File([blob], `${label}.${ext}`, { type: blob.type || "image/png" }));
    const { data } = await apiClient.post<{ url: string }>("/exams/answer-images", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    if (!data?.url) return fail("The image upload did not return a link. Please try again.");
    return data.url;
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(`Your image could not be uploaded: ${extractErrorMessage(err)}`, 0);
  }
}
