import { useQuery } from "@tanstack/react-query";
import * as profileApi from "@/lib/api/profile";

/**
 * Loads what the learner already gave us (name and email from sign-up, any saved academic
 * details) so the wizard never asks for it again. Reading from the server, not the persisted
 * auth store, avoids the first-render race where the store has not hydrated yet.
 */
export function useRegistrationPrefill() {
  const me = useQuery({
    queryKey: ["me"],
    queryFn: profileApi.getMe,
    staleTime: 0,
  });

  // The academic profile is optional context: a failure here must never block the form.
  const academic = useQuery({
    queryKey: ["student-profile"],
    queryFn: profileApi.getAcademicProfile,
    retry: false,
    enabled: me.isSuccess,
  });

  return {
    user: me.data,
    academic: academic.data,
    /** Ready once the user is known and the academic lookup has settled either way. */
    isLoading: me.isLoading || (me.isSuccess && academic.isLoading),
    isError: me.isError,
    refetch: me.refetch,
  };
}
