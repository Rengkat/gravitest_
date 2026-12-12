import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const post = vi.fn();
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiClient: { post: (...a: unknown[]) => post(...a) } };
});

import { uploadDiagramDataUrl } from "../uploadDiagram";

const PNG_DATA_URL = "data:image/png;base64,iVBORw0KGgo=";

beforeEach(() => {
  post.mockReset();
  // jsdom has no createImageBitmap; a small image is returned unchanged by the helper.
  vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({ width: 400, height: 300, close: vi.fn() }));
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({ blob: async () => new Blob([new Uint8Array(100)], { type: "image/png" }) }),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("uploadDiagramDataUrl", () => {
  it("sends the picture to the STUDENT answer-image endpoint and returns the URL the grader will read", async () => {
    post.mockResolvedValue({ data: { url: "https://cdn.test/answer-images/2026/a.png" } });
    const url = await uploadDiagramDataUrl(PNG_DATA_URL, "upload-1");
    expect(url).toBe("https://cdn.test/answer-images/2026/a.png");
    expect(post.mock.calls[0][0]).toBe("/exams/answer-images");
    const form = post.mock.calls[0][1] as FormData;
    expect((form.get("file") as File).type).toBe("image/png");
  });

  it("THROWS a readable error when the upload fails — it must never quietly return nothing (that graded work as blank)", async () => {
    post.mockRejectedValue(Object.assign(new Error("Request failed"), { isAxiosError: true, response: { data: { message: "Forbidden resource" } } }));
    await expect(uploadDiagramDataUrl(PNG_DATA_URL, "upload-1")).rejects.toThrow(/could not be uploaded/i);
  });

  it("refuses a PDF with a clear message instead of dropping it", async () => {
    await expect(uploadDiagramDataUrl("data:application/pdf;base64,JVBERi0=", "upload-1")).rejects.toThrow(/PDF/i);
    expect(post).not.toHaveBeenCalled();
  });

  it("explains an image the browser cannot decode (e.g. HEIC)", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn().mockRejectedValue(new Error("decode")));
    await expect(uploadDiagramDataUrl(PNG_DATA_URL, "upload-1")).rejects.toThrow(/JPG, PNG or WebP/);
  });
});
