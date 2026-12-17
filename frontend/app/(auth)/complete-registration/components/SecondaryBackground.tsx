"use client";

import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { School, BookOpen } from "lucide-react";
import { secondaryBackgroundSchema, type SecondaryBackgroundData } from "../schemas";
import { CLASSES, GRADUATION_YEARS, SUBJECTS } from "../constants";
import { FieldWrapper, SectionHeader, SubjectChipGrid, inputCls } from "./Formprimitives";
import { WizardNav } from "./WizardNav";

interface Props {
  defaultValues?: Partial<SecondaryBackgroundData>;
  onNext: (data: SecondaryBackgroundData) => void;
  onBack?: () => void;
  onSkip: () => void;
  isSkipping?: boolean;
}

export function SecondaryBackground({ defaultValues, onNext, onBack, onSkip, isSkipping }: Props) {
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<SecondaryBackgroundData>({
    resolver: zodResolver(secondaryBackgroundSchema),
    defaultValues: { focusSubjects: [], ...defaultValues },
    mode: "onChange",
  });

  return (
    <form onSubmit={handleSubmit(onNext)} className="space-y-6">
      <div
        className="bg-white rounded-2xl border p-6"
        style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <SectionHeader
          icon={School}
          title="School Information"
          description="Tell us about your current academic level and institution."
          color="#8b5cf6"
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FieldWrapper label="Current School" required error={errors.currentSchool}>
            <div className="relative">
              <School
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
              />
              <input
                {...register("currentSchool")}
                type="text"
                placeholder="e.g., Lagos Preparatory School"
                className={`${inputCls(errors.currentSchool)} pl-10`}
              />
            </div>
          </FieldWrapper>

          <FieldWrapper label="Current Class / Level" required error={errors.currentClass}>
            <select {...register("currentClass")} className={inputCls(errors.currentClass)}>
              <option value="">Select class</option>
              <optgroup label="Junior Secondary">
                {CLASSES.filter((c) => c.startsWith("JSS")).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Senior Secondary">
                {CLASSES.filter((c) => c.startsWith("SS")).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Higher Education">
                {CLASSES.filter((c) => c.includes("Level") || c === "Postgraduate").map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </optgroup>
            </select>
          </FieldWrapper>

          <FieldWrapper label="Expected Graduation Year" required error={errors.graduationYear}>
            <select {...register("graduationYear")} className={inputCls(errors.graduationYear)}>
              <option value="">Select year</option>
              {GRADUATION_YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </FieldWrapper>
        </div>
      </div>

      <div
        className="bg-white rounded-2xl border p-6"
        style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <SectionHeader
          icon={BookOpen}
          title="Focus Subjects"
          description="Pick up to 6 subjects you want to prioritise. We'll tailor your content and practice questions around these."
          color="#f59e0b"
        />

        <Controller
          control={control}
          name="focusSubjects"
          render={({ field, fieldState }) => (
            <SubjectChipGrid
              subjects={SUBJECTS}
              value={field.value ?? []}
              onChange={field.onChange}
              max={6}
              error={fieldState.error}
            />
          )}
        />
      </div>

      <WizardNav onBack={onBack} onSkip={onSkip} isSkipping={isSkipping} />
    </form>
  );
}
