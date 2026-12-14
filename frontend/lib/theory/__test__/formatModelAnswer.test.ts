import { describe, it, expect } from "vitest";
import { formatModelAnswer } from "../formatModelAnswer";

// The real Question 7 mark scheme as stored: one compact paragraph.
const COMPACT =
  "(a) Slant height: l² = 48² + 14² = 2500 → l = 50 m. Curved surface area of cone = πrl = 22/7 × 14 × 50 = 2200 m². " +
  "Surface area of hemisphere = 2πr² = 1232 m². Total surface area = 3432 m² (3 s.f.). " +
  "(b) Let Sesay’s and Museh’s present ages be x and y. (y − 5) = 2(x − 5) → 2x − y = 5 … (1). x + y = 100 … (2). " +
  "Adding: 3x = 105 → x = 35. Sesay’s present age = 35 years.";

describe("formatModelAnswer", () => {
  it("puts each part under its own heading and each step on its own line", () => {
    const out = formatModelAnswer(COMPACT);
    expect(out).toContain("**(a)**\n- Slant height: l² = 48² + 14² = 2500 → l = 50 m.\n- Curved surface area of cone");
    expect(out).toContain("\n\n**(b)**\n- Let Sesay’s and Museh’s present ages be x and y.");
    expect(out).toContain("- Adding: 3x = 105 → x = 35.\n- Sesay’s present age = 35 years.");
    expect(out.split("\n").filter((l) => l.startsWith("- ")).length).toBeGreaterThanOrEqual(8);
  });

  it("does not split inside a working such as (3 s.f.) or an equation chain", () => {
    const out = formatModelAnswer(COMPACT);
    expect(out).toContain("- Total surface area = 3432 m² (3 s.f.).");
    expect(out).toContain("(y − 5) = 2(x − 5) → 2x − y = 5 … (1). x + y = 100 … (2).");
  });

  it("changes no wording: removing the layout gives back the original text", () => {
    const flat = formatModelAnswer(COMPACT).replace(/\*\*/g, "").replace(/\n+- /g, " ").replace(/\n+/g, " ");
    expect(flat.replace(/\s+/g, " ")).toBe(COMPACT.replace(/\s+/g, " "));
  });

  it("for a single part's slice, can drop the leading label (the panel already says which part)", () => {
    const out = formatModelAnswer("(b) Let x be Sesay’s age. Then x = 35.", { hideLeadingPartLabel: true });
    expect(out).toBe("- Let x be Sesay’s age.\n- Then x = 35.");
  });

  it("leaves text the author already laid out alone", () => {
    const authored = "**Step 1**\n- find l\n- find area";
    expect(formatModelAnswer(authored)).toBe(authored);
  });

  it("handles empty input", () => {
    expect(formatModelAnswer(null)).toBe("");
    expect(formatModelAnswer("  ")).toBe("");
  });
});
