"use client";

import { useEffect } from "react";
import { useForm, Controller, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Briefcase, BookOpen } from "lucide-react";
import {
  PROFESSIONAL_EXAMS,
  DELIVERY_LABEL,
  getProfessionalExam,
  getProfessionalLevel,
  getProfessionalLevelSubjects,
} from "@/lib/constants/professional-exams";
import { professionalBackgroundSchema, type ProfessionalBackgroundData } from "../schemas";
import { MAX_PROFESSIONAL_EXAMS } from "../constants";
import {
  ChipGroup,
  FieldWrapper,
  SectionHeader,
  SubjectChipGrid,
  inputCls,
} from "./Formprimitives";
import { WizardNav } from "./WizardNav";

interface Props {
  defaultValues?: Partial<ProfessionalBackgroundData>;
  onNext: (data: ProfessionalBackgroundData) => void;
  onBack?: () => void;
  onSkip: () => void;
  isSkipping?: boolean;
}

const EXAM_OPTIONS = PROFESSIONAL_EXAMS.map((e) => ({
  id: e.id,
  label: e.id,
  description: e.name,
  color: e.color,
}));

export function ProfessionalBackground({
  defaultValues,
  onNext,
  onBack,
  onSkip,
  isSkipping,
}: Props) {
  const {
    handleSubmit,
    control,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<ProfessionalBackgroundData>({
    resolver: zodResolver(professionalBackgroundSchema),
    defaultValues: { examTargets: [], levels: {}, focusSubjects: [], ...defaultValues },
    mode: "onChange",
  });

  const examTargets = useWatch({ control, name: "examTargets" }) ?? [];
  const levels = useWatch({ control, name: "levels" }) ?? {};

  // Papers on offer = the union of each selected exam's papers at the chosen level.
  const availablePapers = Array.from(
    new Set(examTargets.flatMap((id) => getProfessionalLevelSubjects(id, levels[id]))),
  );
  const availableKey = availablePapers.join("|");

  // Keep the form consistent when the selection changes: forget levels of deselected exams
  // and focus papers that are no longer offered.
  useEffect(() => {
    const currentLevels = getValues("levels");
    const keptLevels = Object.fromEntries(
      Object.entries(currentLevels).filter(([id]) => examTargets.includes(id)),
    );
    if (Object.keys(keptLevels).length !== Object.keys(currentLevels).length) {
      setValue("levels", keptLevels, { shouldValidate: true });
    }
    const currentPapers = getValues("focusSubjects");
    const keptPapers = currentPapers.filter((p) => availablePapers.includes(p));
    if (keptPapers.length !== currentPapers.length) {
      setValue("focusSubjects", keptPapers, { shouldValidate: true });
    }
    // availablePapers is derived from examTargets + levels; availableKey tracks its content.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examTargets.join("|"), availableKey]);

  return (
    <form onSubmit={handleSubmit(onNext)} className="space-y-6">
      <div
        className="bg-white rounded-2xl border p-6"
        style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <SectionHeader
          icon={Briefcase}
          title="Your Professional Exam"
          description={`Choose the certification you are preparing for (up to ${MAX_PROFESSIONAL_EXAMS}).`}
          color="#8b5cf6"
        />

        <Controller
          control={control}
          name="examTargets"
          render={({ field, fieldState }) => (
            <ChipGroup
              options={EXAM_OPTIONS}
              value={field.value ?? []}
              onChange={field.onChange}
              max={MAX_PROFESSIONAL_EXAMS}
              error={fieldState.error}
            />
          )}
        />

        {examTargets.length > 0 && (
          <div className="mt-6 space-y-4">
            {examTargets.map((id) => {
              const exam = getProfessionalExam(id);
              if (!exam) return null;
              const level = getProfessionalLevel(exam.id, levels[id]);
              return (
                <div key={id} className="rounded-xl border border-gray-200 p-4">
                  <p className="text-[13px] font-bold text-green-900">{exam.name}</p>
                  <p className="text-[11px] text-text-muted mb-3">{exam.description}</p>
                  <FieldWrapper
                    label={`Your ${exam.id} level / stage`}
                    required
                    hint={level ? `${DELIVERY_LABEL[level.delivery]} · ${level.note}` : undefined}>
                    <select
                      value={levels[id] ?? ""}
                      onChange={(e) =>
                        setValue(
                          "levels",
                          { ...getValues("levels"), [id]: e.target.value },
                          { shouldValidate: true, shouldDirty: true },
                        )
                      }
                      className={inputCls()}>
                      <option value="">Select level</option>
                      {exam.levels.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </FieldWrapper>
                </div>
              );
            })}
            {errors.levels?.message && (
              <p className="text-[11px] text-red-500">{errors.levels.message}</p>
            )}
          </div>
        )}
      </div>

      {availablePapers.length > 0 && (
        <div
          className="bg-white rounded-2xl border p-6"
          style={{ borderColor: "rgba(30,80,50,0.08)" }}>
          <SectionHeader
            icon={BookOpen}
            title="Papers to Prioritise"
            description="Optional. Pick up to 6 papers you want to focus on first."
            color="#f59e0b"
          />
          <Controller
            control={control}
            name="focusSubjects"
            render={({ field, fieldState }) => (
              <SubjectChipGrid
                subjects={availablePapers}
                value={field.value ?? []}
                onChange={field.onChange}
                max={6}
                error={fieldState.error}
              />
            )}
          />
        </div>
      )}

      <WizardNav onBack={onBack} onSkip={onSkip} isSkipping={isSkipping} />
    </form>
  );
}
