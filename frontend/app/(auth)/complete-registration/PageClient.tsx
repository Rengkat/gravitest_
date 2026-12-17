"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle, Mail, AlertCircle, Loader2 } from "lucide-react";

import { STEP_META, type StepKey, type Track } from "./constants";
import type {
  AboutData,
  ProfessionalBackgroundData,
  ProfessionalGoalsData,
  RegistrationDraft,
  SecondaryBackgroundData,
  SecondaryGoalsData,
} from "./schemas";
import { StepAbout } from "./components/StepAbout";
import { SecondaryBackground } from "./components/SecondaryBackground";
import { SecondaryGoals } from "./components/SecondaryGoals";
import { ProfessionalBackground } from "./components/ProfessionalBackground";
import { ProfessionalGoals } from "./components/ProfessionalGoals";
import { SuccessState } from "./components/Successstate";
import { StepProgress } from "./components/Stepprogress";
import { buildAcademicPayload } from "./apiMapping";
import { useRegistrationPrefill } from "./useRegistrationPrefill";
import { extractErrorMessage } from "@/lib/api/client";
import * as profileApi from "@/lib/api/profile";
import { useAuthStore, type UserRole } from "@/lib/store/authStore";

type AccountType = profileApi.AccountType;

const SOCIAL_PROVIDERS = ["google", "facebook"];

export default function CompleteRegistrationPage() {
  const searchParams = useSearchParams();
  const emailParam = searchParams.get("email") ?? "";
  const authUser = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const { user, academic, isLoading, isError, refetch } = useRegistrationPrefill();

  const [stepIndex, setStepIndex] = useState(0);
  const [draft, setDraft] = useState<RegistrationDraft>({});
  const [chosenType, setChosenType] = useState<AccountType | undefined>();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSkipping, setIsSkipping] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const email = user?.email || authUser?.email || emailParam;

  // Social sign-ups never picked a learner track and may arrive without a name; email sign-ups
  // already gave both, so those questions are skipped entirely.
  const isSocial = SOCIAL_PROVIDERS.includes(user?.authProvider ?? "");
  const askName = !user?.firstName?.trim() || !user?.lastName?.trim();
  const askTrack = isSocial;
  const needsAbout = askName || askTrack;

  const accountType: AccountType =
    chosenType ?? (user?.role === "professional_student" ? "professional_student" : "student");
  const track: Track = accountType === "professional_student" ? "professional" : "secondary";

  const stepKeys: StepKey[] = useMemo(
    () => (needsAbout ? ["about", "background", "goals"] : ["background", "goals"]),
    [needsAbout],
  );
  const steps = stepKeys.map((key) => ({ key, ...STEP_META[track][key] }));
  const currentKey = stepKeys[stepIndex] ?? stepKeys[0];
  const isFirst = stepIndex === 0;

  const goTo = (index: number) => {
    setStepIndex(index);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const next = () => goTo(Math.min(stepIndex + 1, stepKeys.length - 1));
  const back = isFirst ? undefined : () => goTo(stepIndex - 1);

  // ─── Prefill values ──────────────────────────────────────
  const aboutDefaults: Partial<AboutData> = {
    firstName: user?.firstName ?? "",
    lastName: user?.lastName ?? "",
    accountType: chosenType,
    ...draft.about,
  };

  const secondaryBackgroundDefaults: Partial<SecondaryBackgroundData> = {
    currentSchool: academic?.currentSchool ?? "",
    currentClass: academic?.currentClass ?? "",
    graduationYear: academic?.graduationYear ? String(academic.graduationYear) : "",
    ...draft.secondaryBackground,
  };

  const secondaryGoalsDefaults: Partial<SecondaryGoalsData> = {
    targetScore: academic?.targetScore ? String(academic.targetScore) : "",
    targetCourse: academic?.targetCourse ?? "",
    ...draft.secondaryGoals,
  };

  const professionalGoalsDefaults: Partial<ProfessionalGoalsData> = {
    targetScore: academic?.targetScore ? String(academic.targetScore) : "",
    ...draft.professionalGoals,
  };

  // ─── Handlers ────────────────────────────────────────────
  const handleAbout = (data: AboutData) => {
    setDraft((prev) => ({ ...prev, about: data }));
    if (askTrack) setChosenType(data.accountType);
    next();
  };

  const handleSecondaryBackground = (data: SecondaryBackgroundData) => {
    setDraft((prev) => ({ ...prev, secondaryBackground: data }));
    next();
  };

  const handleProfessionalBackground = (data: ProfessionalBackgroundData) => {
    setDraft((prev) => ({ ...prev, professionalBackground: data }));
    next();
  };

  const finish = async (finalDraft: RegistrationDraft) => {
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      // 1. Account fields — only what the learner actually had to supply.
      const about = finalDraft.about;
      if (about) {
        const changes: profileApi.UpdateUserPayload = {};
        if (askName) {
          changes.firstName = about.firstName.trim();
          changes.lastName = about.lastName.trim();
        }
        if (about.gender) changes.gender = about.gender;
        if (Object.keys(changes).length > 0) await profileApi.updateMe(changes);
      }

      // 2. Learner profile (school / exams / papers / goals).
      await profileApi.updateAcademicProfile(buildAcademicPayload(track, finalDraft));

      // 3. Mark onboarded. Social sign-ups also tell the backend which track they chose.
      const updated = await profileApi.completeOnboarding(askTrack ? accountType : undefined);
      if (authUser) {
        setUser({
          ...authUser,
          firstName: about && askName ? about.firstName.trim() : authUser.firstName,
          lastName: about && askName ? about.lastName.trim() : authUser.lastName,
          role: (updated.role as UserRole) ?? authUser.role,
          isOnboarded: updated.isOnboarded,
        });
      }
      setDraft(finalDraft);
      setIsDone(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setSubmitError(extractErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSecondaryGoals = async (data: SecondaryGoalsData) =>
    finish({ ...draft, secondaryGoals: data });

  const handleProfessionalGoals = async (data: ProfessionalGoalsData) =>
    finish({ ...draft, professionalGoals: data });

  // Completing the profile is optional: skipping sends nothing but the onboarding flag (and the
  // chosen track, for social sign-ups) so the learner is not routed back here.
  const handleSkip = async () => {
    if (isSkipping || isSubmitting) return;
    setIsSkipping(true);
    setSubmitError(null);
    try {
      const updated = await profileApi.completeOnboarding(
        askTrack && chosenType ? chosenType : undefined,
      );
      if (authUser) {
        setUser({
          ...authUser,
          role: (updated.role as UserRole) ?? authUser.role,
          isOnboarded: updated.isOnboarded,
        });
      }
      // Full navigation so middleware re-reads the fresh gt_onboarded cookie.
      window.location.href = "/dashboard";
    } catch (err) {
      setSubmitError(extractErrorMessage(err));
      setIsSkipping(false);
    }
  };

  // ─── Render ──────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-cream py-12 px-4">
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-green-100 mb-4 shadow-md">
            <CheckCircle size={32} className="text-green-600" />
          </div>
          <h1 className="font-serif text-3xl text-green-900 mb-2">Complete Your Profile</h1>
          <p className="text-text-muted">
            Welcome to Gravitest! Let&apos;s set up your personalised learning journey.
          </p>
          {email && (
            <div className="inline-flex items-center gap-1.5 mt-2 px-3 py-1 rounded-full bg-green-50 text-[13px] text-green-700">
              <Mail size={13} />
              {email}
            </div>
          )}
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16 text-green-700">
            <Loader2 className="animate-spin" size={28} />
          </div>
        ) : isError ? (
          <div className="text-center py-12">
            <p className="text-red-600 text-sm mb-4">We couldn&apos;t load your account details.</p>
            <button
              type="button"
              onClick={() => refetch()}
              className="px-6 py-2.5 rounded-xl bg-green-800 text-white text-[14px] font-semibold hover:bg-green-700">
              Try again
            </button>
          </div>
        ) : (
          <>
            {!isDone && <StepProgress steps={steps} currentIndex={stepIndex} />}

            {submitError && (
              <div className="flex items-center gap-2 text-red-600 text-sm bg-red-50 border border-red-100 rounded-xl px-4 py-3 mb-5 max-w-2xl mx-auto">
                <AlertCircle size={16} strokeWidth={2.5} className="shrink-0" />
                {submitError}
              </div>
            )}

            {isDone ? (
              <div
                className="bg-white rounded-2xl border p-8"
                style={{ borderColor: "rgba(30,80,50,0.08)" }}>
                <SuccessState
                  firstName={draft.about?.firstName?.trim() || user?.firstName}
                  track={track}
                  draft={draft}
                />
              </div>
            ) : (
              <>
                {currentKey === "about" && (
                  <StepAbout
                    defaultValues={aboutDefaults}
                    email={email}
                    askName={askName}
                    askTrack={askTrack}
                    onNext={handleAbout}
                    onSkip={handleSkip}
                    isSkipping={isSkipping}
                  />
                )}

                {currentKey === "background" && track === "secondary" && (
                  <SecondaryBackground
                    defaultValues={secondaryBackgroundDefaults}
                    onNext={handleSecondaryBackground}
                    onBack={back}
                    onSkip={handleSkip}
                    isSkipping={isSkipping}
                  />
                )}
                {currentKey === "background" && track === "professional" && (
                  <ProfessionalBackground
                    defaultValues={draft.professionalBackground}
                    onNext={handleProfessionalBackground}
                    onBack={back}
                    onSkip={handleSkip}
                    isSkipping={isSkipping}
                  />
                )}

                {currentKey === "goals" && track === "secondary" && (
                  <SecondaryGoals
                    defaultValues={secondaryGoalsDefaults}
                    onSubmit={handleSecondaryGoals}
                    onBack={back}
                    isSubmitting={isSubmitting}
                    onSkip={handleSkip}
                    isSkipping={isSkipping}
                  />
                )}
                {currentKey === "goals" && track === "professional" && (
                  <ProfessionalGoals
                    defaultValues={professionalGoalsDefaults}
                    examTargets={draft.professionalBackground?.examTargets ?? []}
                    onSubmit={handleProfessionalGoals}
                    onBack={back}
                    isSubmitting={isSubmitting}
                    onSkip={handleSkip}
                    isSkipping={isSkipping}
                  />
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
