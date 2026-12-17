"use client";

import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { User, Mail, GraduationCap, Briefcase } from "lucide-react";
import { aboutSchema, type AboutData } from "../schemas";
import { FieldWrapper, SectionHeader, ErrorMessage, inputCls } from "./Formprimitives";
import { WizardNav } from "./WizardNav";

interface Props {
  defaultValues: Partial<AboutData>;
  /** Verified at sign-up; shown read-only. */
  email: string;
  /** Show the name inputs only when the account has no name yet (some social logins omit it). */
  askName: boolean;
  /** Social sign-ups never chose a learner track, so ask. Email sign-ups chose theirs at registration. */
  askTrack: boolean;
  onNext: (data: AboutData) => void;
  onSkip: () => void;
  isSkipping?: boolean;
}

const TRACKS = [
  {
    id: "student" as const,
    icon: GraduationCap,
    title: "Secondary school student",
    description: "JAMB, WAEC, NECO and Post-UTME",
  },
  {
    id: "professional_student" as const,
    icon: Briefcase,
    title: "Professional",
    description: "ICAN, CIBN, NMCN, Law School and other certifications",
  },
];

export function StepAbout({
  defaultValues,
  email,
  askName,
  askTrack,
  onNext,
  onSkip,
  isSkipping,
}: Props) {
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<AboutData>({
    resolver: zodResolver(aboutSchema),
    defaultValues,
    mode: "onChange",
  });

  return (
    <form onSubmit={handleSubmit(onNext)} className="space-y-6">
      <div
        className="bg-white rounded-2xl border p-6"
        style={{ borderColor: "rgba(30,80,50,0.08)" }}>
        <SectionHeader
          icon={User}
          title="About You"
          description="We already have your sign-up details. Just confirm the rest."
        />

        {/* Already known — shown, never re-asked */}
        <div className="flex items-center gap-2 text-[13px] text-text-muted mb-4">
          <Mail size={15} className="shrink-0" />
          <span className="truncate">{email}</span>
          <span className="text-[11px]">· verified</span>
        </div>

        {askName && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <FieldWrapper label="First Name" required error={errors.firstName}>
              <input
                {...register("firstName")}
                type="text"
                placeholder="e.g., Oluwaseun"
                className={inputCls(errors.firstName)}
              />
            </FieldWrapper>
            <FieldWrapper label="Last Name" required error={errors.lastName}>
              <input
                {...register("lastName")}
                type="text"
                placeholder="e.g., Adebayo"
                className={inputCls(errors.lastName)}
              />
            </FieldWrapper>
          </div>
        )}

        {askTrack && (
          <Controller
            control={control}
            name="accountType"
            render={({ field, fieldState }) => (
              <div>
                <p className="block text-[12px] font-semibold text-green-900 mb-2">
                  What are you preparing for?<span className="text-red-500 ml-0.5">*</span>
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {TRACKS.map((track) => {
                    const selected = field.value === track.id;
                    const Icon = track.icon;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => field.onChange(track.id)}
                        aria-pressed={selected}
                        className={`text-left p-4 rounded-xl border-2 transition-all ${
                          selected
                            ? "border-green-700 bg-green-50"
                            : "border-gray-200 bg-white hover:border-green-300"
                        }`}>
                        <Icon size={18} className={selected ? "text-green-700" : "text-text-muted"} />
                        <p className="text-[13px] font-bold text-green-900 mt-2">{track.title}</p>
                        <p className="text-[11px] text-text-muted mt-0.5">{track.description}</p>
                      </button>
                    );
                  })}
                </div>
                {fieldState.error && (
                  <ErrorMessage message={fieldState.error.message ?? "Please choose one"} />
                )}
              </div>
            )}
          />
        )}
      </div>

      <WizardNav onSkip={onSkip} isSkipping={isSkipping} />
    </form>
  );
}
