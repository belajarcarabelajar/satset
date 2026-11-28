import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { onboardingApi } from '@/api/onboardingApi';

export interface SurveyData {
  user_role: string;
  user_role_other: string;
  usage_goal: string[];
  usage_goal_other: string;
  experience_level: string;
  discovery_source: string;
  discovery_source_other: string;
}

export const INITIAL_SURVEY_DATA: SurveyData = {
  user_role: '',
  user_role_other: '',
  usage_goal: [],
  usage_goal_other: '',
  experience_level: '',
  discovery_source: '',
  discovery_source_other: '',
};

export const SURVEY_DONE_KEY = 'satset_survey_done';

export function useOnboarding() {
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const checkOnboardingStatus = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          setIsLoading(false);
          return;
        }

        const { data: profile } = await onboardingApi.getOnboardingStatus(user.id);

        if (profile && !profile.onboarding_completed) {
          setShowOnboarding(true);
        } else {
          // Survey already completed — signal tour that it can auto-start
          try {
            localStorage.setItem(SURVEY_DONE_KEY, 'true');
          } catch {
            // Ignore localStorage errors
          }
          window.dispatchEvent(new Event('satset-survey-done'));
        }
      } catch (error) {
        if (import.meta.env.DEV) {
           
          console.log("[ERROR]",'[useOnboarding] Error checking status:', error);
        }
      } finally {
        setIsLoading(false);
      }
    };

    checkOnboardingStatus();
  }, []);

  const submitSurvey = useCallback(async (surveyData: SurveyData, version: number) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      await onboardingApi.upsertOnboardingSurvey({
        user_id: user.id,
        user_role: surveyData.user_role || null,
        user_role_other: surveyData.user_role_other || null,
        usage_goal: surveyData.usage_goal.length > 0 ? surveyData.usage_goal : null,
        usage_goal_other: surveyData.usage_goal_other || null,
        experience_level: surveyData.experience_level || null,
        discovery_source: surveyData.discovery_source || null,
        discovery_source_other: surveyData.discovery_source_other || null,
        survey_version: version,
        skipped: false,
      });

      await onboardingApi.markOnboardingComplete(user.id);

      // Signal tour to start after survey completion
      try {
        localStorage.setItem(SURVEY_DONE_KEY, 'true');
      } catch {
        // Ignore localStorage errors
      }
      window.dispatchEvent(new Event('satset-survey-done'));

      setShowOnboarding(false);
    } catch (error) {
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]",'[useOnboarding] Error submitting survey:', error);
      }
    }
  }, []);

  const skipOnboarding = useCallback(async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      await onboardingApi.upsertOnboardingSurvey({
        user_id: user.id,
        skipped: true,
        survey_version: 1,
      });

      await onboardingApi.markOnboardingComplete(user.id);

      // Signal tour to start after survey skip
      try {
        localStorage.setItem(SURVEY_DONE_KEY, 'true');
      } catch {
        // Ignore localStorage errors
      }
      window.dispatchEvent(new Event('satset-survey-done'));

      setShowOnboarding(false);
    } catch (error) {
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]",'[useOnboarding] Error skipping onboarding:', error);
      }
    }
  }, []);

  return { showOnboarding, isLoading, submitSurvey, skipOnboarding };
}
