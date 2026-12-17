import { describe, expect, it } from "vitest";
import { Subject } from "@/utils/enums";
import { SUBJECT_LABEL_TO_ENUM } from "@/utils/subjectMapping";
import { ALL_SUBJECTS } from "@/lib/constants/subjects";
import {
  PROFESSIONAL_EXAMS,
  PROFESSIONAL_SUBJECTS,
  getProfessionalExamFormats,
  getProfessionalExamSubjects,
  getProfessionalLevel,
  levelQuestionTypes,
} from "./professional-exams";

describe("professional exam catalogue", () => {
  it("has unique exam ids and unique level ids within each exam", () => {
    const examIds = PROFESSIONAL_EXAMS.map((e) => e.id);
    expect(new Set(examIds).size).toBe(examIds.length);
    PROFESSIONAL_EXAMS.forEach((e) => {
      const levelIds = e.levels.map((l) => l.id);
      expect(new Set(levelIds).size, e.id).toBe(levelIds.length);
      e.levels.forEach((l) => expect(l.formats.length, `${e.id}.${l.id}`).toBeGreaterThan(0));
    });
  });

  it("only references subject lists that exist, and every paper maps to a Subject enum value", () => {
    PROFESSIONAL_EXAMS.forEach((e) =>
      e.levels.forEach((l) => {
        if (l.subjectsKey) expect(PROFESSIONAL_SUBJECTS[l.subjectsKey], `${e.id}.${l.id}`).toBeDefined();
      }),
    );
    const enumValues = new Set<string>(Object.values(Subject));
    Object.values(PROFESSIONAL_SUBJECTS)
      .flat()
      .forEach((label) => {
        const value = SUBJECT_LABEL_TO_ENUM[label];
        expect(value, label).toBeDefined();
        expect(enumValues.has(value), label).toBe(true);
      });
  });

  it("keeps the admin subject list in sync with the Subject enum", () => {
    const listed = new Set(ALL_SUBJECTS.map((s) => s.value));
    Object.values(Subject).forEach((v) => expect(listed.has(v), v).toBe(true));
  });

  it("only pre-fills a paper size where it is published", () => {
    expect(getProfessionalLevel("PCN", "PEP")?.defaults).toEqual({ numQuestions: 200, timeLimit: 135 });
    expect(getProfessionalLevel("CIS", "LEVEL_1")?.defaults).toEqual({ numQuestions: 150, timeLimit: 180 });
    expect(getProfessionalLevel("CIBN", "DIPLOMA")?.defaults).toBeUndefined();
  });

  it("mirrors each body's real question formats", () => {
    // CIPM is 100% MCQ at every level
    expect(getProfessionalExamFormats("cipm")).toEqual(["MCQ"]);
    // ICAN Skills / Professional are written only
    expect(getProfessionalLevel("ICAN", "SKILLS")?.formats).toEqual(["THEORY"]);
    // Mixed is offered only where a level has both MCQ and theory
    const foundation = getProfessionalLevel("ICAN", "FOUNDATION")!;
    expect(levelQuestionTypes(foundation)).toContain("ALL");
    expect(levelQuestionTypes(getProfessionalLevel("TRCN", "PQE")!)).toEqual(["MCQ"]);
  });

  it("looks exams up case-insensitively and scopes admin subjects to the exam", () => {
    expect(getProfessionalExamSubjects("pcn")).toContain("Pharmacognosy");
    expect(getProfessionalExamSubjects("jamb")).toEqual([]);
  });
});
