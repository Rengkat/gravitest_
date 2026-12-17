"use client";

import { useState } from "react";
import { useForm, Controller, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Target, Trophy, BookOpen } from "lucide-react";
import { secondaryGoalsSchema, type SecondaryGoalsData } from "../schemas";
import { SECONDARY_EXAMS, SCORE_PRESETS, POPULAR_COURSES } from "../constants";
import { FieldWrapper, SectionHeader, ChipGroup, inputCls } from "./Formprimitives";
import { WizardNav } from "./WizardNav";

interface Props {
  defaultValues?: Partial<SecondaryGoalsData>;
  onSubmit: (data: SecondaryGoalsData) => Promise<void>;
  onBack?: () => void;
  isSubmitting: boolean;
  onSkip: () => void;
  isSkipping?: boolean;
}

export function SecondaryGoals({
  defaultValues,
  onSubmit,
  onBack,
  isSubmitting,
  onSkip,
  isSkipping,
}: Props) {
  const [courseQuery, setCourseQuery] = useState(defaultValues?.targetCourse ?? "");
  const [showSuggestions, setShowSuggestions] = useState(false);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<SecondaryGoalsData>({
    resolver: zodResolver(secondaryGoalsSchema),
    defaultValues: { examTargets: [], targetCourse: "", ...defaultValues },
    mode: "onChange",
  });

  const targets = useWatch({ control, name: "examTargets" }) ?? [];
  // JAMB goals are out of 400; WAEC / NECO / Post-UTME goals are percentages.
  const scoreMax = targets.includes("jamb") ? 400 : 100;
  // A course only matters to students heading into university admission.
  const needsCourse = targets.includes("jamb") || targets.includes("post-utme");

  const courseSuggestions = POPULAR_COURSES.filter((c) =>
    c.toLowerCase().includes(courseQuery.toLowerCase()),
  );

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <div
        className="bg-white rounded-2xl border p-6"
        style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <SectionHeader
          icon={Target}
          title="Exam Targets"
          description="Which exams are you preparing for? We'll customise your practice questions and study materials."
          color="#ef4444"
        />

        <Controller
          control={control}
          name="examTargets"
          render={({ field, fieldState }) => (
            <ChipGroup
              options={SECONDARY_EXAMS.map((e) => ({
                id: e.id,
                label: e.label,
                description: e.description,
                color: e.color,
              }))}
              value={field.value ?? []}
              onChange={field.onChange}
              error={fieldState.error}
            />
          )}
        />

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-2">
          {SECONDARY_EXAMS.map((e) => (
            <div key={e.id} className="flex items-start gap-2 text-[11px] text-text-muted">
              <span
                className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0"
                style={{ background: e.color }}
              />
              <span>
                <strong style={{ color: e.color }}>{e.label}</strong> — {e.description}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div
        className="bg-white rounded-2xl border p-6"
        style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <SectionHeader
          icon={Trophy}
          title={needsCourse ? "Score & Course Target" : "Score Target"}
          description="Setting a clear goal keeps you motivated and helps us track your progress."
          color="#f59e0b"
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <FieldWrapper
              label="Target Score"
              required
              error={errors.targetScore}
              hint={
                scoreMax === 400
                  ? "JAMB scores are out of 400"
                  : "WAEC / NECO / Post-UTME targets are percentages"
              }>
              <input
                {...register("targetScore")}
                type="number"
                placeholder={scoreMax === 400 ? "e.g., 320" : "e.g., 85"}
                min={1}
                max={scoreMax}
                className={inputCls(errors.targetScore)}
              />
            </FieldWrapper>

            <div className="mt-3">
              <p className="text-[11px] text-text-muted mb-2">Quick presets:</p>
              <div className="flex flex-wrap gap-2">
                {SCORE_PRESETS.filter((p) => (scoreMax === 400 ? true : p.exam !== "jamb")).map(
                  (p) => (
                    <button
                      key={p.value + p.exam}
                      type="button"
                      onClick={() => setValue("targetScore", p.value, { shouldValidate: true })}
                      className="px-3 py-1.5 rounded-lg bg-cream border border-gray-200 hover:border-green-400 text-[12px] font-semibold text-green-900 transition-all"
                      title={p.description}>
                      {p.label}
                      <span className="ml-1 text-[10px] text-text-muted capitalize">({p.exam})</span>
                    </button>
                  ),
                )}
              </div>
            </div>
          </div>

          {needsCourse && (
            <div>
              <FieldWrapper
                label="Target Course / Programme"
                required
                error={errors.targetCourse}
                hint="What course do you want to study?">
                <div className="relative">
                  <BookOpen
                    size={16}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
                  />
                  <input
                    {...register("targetCourse")}
                    type="text"
                    value={courseQuery}
                    onChange={(e) => {
                      setCourseQuery(e.target.value);
                      setValue("targetCourse", e.target.value, { shouldValidate: true });
                      setShowSuggestions(true);
                    }}
                    onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                    onFocus={() => setShowSuggestions(true)}
                    placeholder="e.g., Medicine and Surgery"
                    className={`${inputCls(errors.targetCourse)} pl-10`}
                    autoComplete="off"
                  />
                  {showSuggestions && courseQuery.length >= 2 && courseSuggestions.length > 0 && (
                    <div className="absolute z-20 top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-lg max-h-48 overflow-y-auto">
                      {courseSuggestions.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onMouseDown={() => {
                            setCourseQuery(c);
                            setValue("targetCourse", c, { shouldValidate: true });
                            setShowSuggestions(false);
                          }}
                          className="w-full px-4 py-2.5 text-left text-[13px] text-green-900 hover:bg-green-50 transition-colors first:rounded-t-xl last:rounded-b-xl">
                          {c}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </FieldWrapper>

              <div className="mt-3">
                <p className="text-[11px] text-text-muted mb-2">Popular courses:</p>
                <div className="flex flex-wrap gap-1.5">
                  {POPULAR_COURSES.slice(0, 6).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setCourseQuery(c);
                        setValue("targetCourse", c, { shouldValidate: true });
                      }}
                      className="px-2.5 py-1 rounded-full bg-cream border border-gray-200 hover:border-green-400 text-[11px] text-text-muted hover:text-green-900 transition-all">
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <WizardNav
        onBack={onBack}
        onSkip={onSkip}
        isSkipping={isSkipping}
        isFinal
        isSubmitting={isSubmitting}
      />
    </form>
  );
}
