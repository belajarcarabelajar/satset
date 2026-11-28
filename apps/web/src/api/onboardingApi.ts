import { api } from "./client";
import type { OnboardingSurveyInsert } from "./types";

export const onboardingApi = {
  /** Check whether a user has completed the onboarding flow. */
  async getOnboardingStatus(userId: string) {
    return await api
      .from('profiles')
      .select('onboarding_completed')
      .eq('id', userId)
      .single();
  },

  /** Save or update the onboarding survey (upsert by primary key). */
  async upsertOnboardingSurvey(data: OnboardingSurveyInsert) {
    return await api.from('onboarding_surveys').upsert(data);
  },

  /** Mark onboarding as complete with a timestamp for analytics. */
  async markOnboardingComplete(userId: string) {
    return await api
      .from('profiles')
      .update({
        onboarding_completed: true,
        onboarding_completed_at: new Date().toISOString(),
      })
      .eq('id', userId);
  },
};
