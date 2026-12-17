"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import { CalendarDays, Trophy } from "lucide-react";
import { getProfessionalExam } from "@/lib/constants/professional-exams";
import { professionalGoalsSchema, type ProfessionalGoalsData } from "../schemas";
import { FieldWrapper, SectionHeader, inputCls } from "./Formprimitives";
import { WizardNav } from "./WizardNav";

interface Props {
  defaultValues?: Partial<ProfessionalGoalsData>;
  /** Exams chosen in the previous step, used to show when each body sits. */
  examTargets: string[];
  onSubmit: (data: ProfessionalGoalsData) => Promise<void>;
  onBack?: () => void;
  isSubmitting: boolean;
  onSkip: () => void;
  isSkipping?: boolean;
}

export function ProfessionalGoals({
  defaultValues,
  examTargets,
  onSubmit,
  onBack,
  isSubmitting,
  onSkip,
  isSkipping,
}: Props) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ProfessionalGoalsData>({
    resolver: zodResolver(professionalGoalsSchema),
    defaultValues,
    mode: "onChange",
  });

  const sittings = examTargets
    .map((id) => getProfessionalExam(id))
    .filter((e): e is NonNullable<typeof e> => Boolean(e?.sittings));
  const today = format(new Date(), "yyyy-MM-dd");

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <div
        className="bg-white rounded-2xl border p-6"
        style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <SectionHeader
          icon={CalendarDays}
          title="Your Sitting"
          description="Optional. Tell us when you plan to write so we can pace your preparation."
          color="#ef4444"
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <FieldWrapper label="Target exam date" error={errors.examDate}>
            <input
              {...register("examDate")}
              type="date"
              min={today}
              className={inputCls(errors.examDate)}
            />
          </FieldWrapper>

          {sittings.length > 0 && (
            <ul className="space-y-1.5 text-[12px] text-text-muted self-center">
              {sittings.map((e) => (
                <li key={e.id}>
                  <strong className="text-green-900">{e.id}</strong> sits {e.sittings}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div
        className="bg-white rounded-2xl border p-6"
        style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <SectionHeader
          icon={Trophy}
          title="Score Target"
          description="Optional. The mark you want to consistently reach in practice."
          color="#f59e0b"
        />
        <div className="max-w-xs">
          <FieldWrapper label="Target score (%)" error={errors.targetScore}>
            <input
              {...register("targetScore")}
              type="number"
              min={1}
              max={100}
              placeholder="e.g., 70"
              className={inputCls(errors.targetScore)}
            />
          </FieldWrapper>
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
