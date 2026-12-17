import { describe, expect, it } from "vitest";
import {
  PROFESSIONAL_EXAMS,
  getProfessionalLevelSubjects,
} from "@/lib/constants/professional-exams";
import { buildAcademicPayload, toBackendExamType } from "./apiMapping";

describe("toBackendExamType", () => {
  it("lowercases ids and maps post-utme", () => {
    expect(toBackendExamType("JAMB")).toBe("jamb");
    expect(toBackendExamType("post-utme")).toBe("post_utme");
    expect(toBackendExamType("ICAN")).toBe("ican");
  });
});

describe("buildAcademicPayload", () => {
  it("maps a secondary learner's answers", () => {
    const payload = buildAcademicPayload("secondary", {
      secondaryBackground: {
        currentSchool: "Lagos Prep",
        currentClass: "SS3",
        graduationYear: "2027",
        focusSubjects: ["Mathematics", "English Language"],
      },
      secondaryGoals: {
        examTargets: ["jamb", "post-utme"],
        targetScore: "320",
        targetCourse: "Medicine",
      },
    });
    expect(payload).toMatchObject({
      currentSchool: "Lagos Prep",
      currentClass: "SS3",
      graduationYear: 2027,
      focusSubjects: ["mathematics", "english"],
      examTargets: ["jamb", "post_utme"],
      targetScore: 320,
      targetCourse: "Medicine",
    });
  });

  it("maps a professional learner without school fields", () => {
    const exam = PROFESSIONAL_EXAMS[0];
    const level = exam.levels[0];
    const payload = buildAcademicPayload("professional", {
      professionalBackground: {
        examTargets: [exam.id],
        levels: { [exam.id]: level.id },
        focusSubjects: [],
      },
      professionalGoals: { examDate: "2027-05-10", targetScore: "70" },
    });
    expect(payload.examTargets).toEqual([exam.id.toLowerCase()]);
    expect(payload.currentClass).toContain(level.label);
    expect(payload.currentClass?.length).toBeLessThanOrEqual(100);
    expect(payload.examDate).toBe("2027-05-10");
    expect(payload.targetScore).toBe(70);
    expect(payload).not.toHaveProperty("currentSchool");
    expect(payload).not.toHaveProperty("graduationYear");
  });

  it("sends null for optional professional goals left blank", () => {
    const payload = buildAcademicPayload("professional", {
      professionalBackground: { examTargets: [], levels: {}, focusSubjects: [] },
      professionalGoals: {},
    });
    expect(payload.targetScore).toBeNull();
    expect(payload.examDate).toBeNull();
  });
});

describe("getProfessionalLevelSubjects", () => {
  it("falls back to the exam's papers for an unknown level", () => {
    const exam = PROFESSIONAL_EXAMS[0];
    expect(getProfessionalLevelSubjects(exam.id, "nope")).toEqual(
      getProfessionalLevelSubjects(exam.id, undefined),
    );
  });
});
