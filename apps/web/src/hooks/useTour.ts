import { useState, useEffect, useCallback, useRef } from 'react';
import { useViewport } from './use-viewport';
import { tourSteps } from '@/components/tour/tourSteps';
import { supabase } from '@/integrations/supabase/client';
import { SURVEY_DONE_KEY } from './useOnboarding';

const TOUR_COMPLETED_KEY = 'satset_tour_completed';

interface UseTourReturn {
  isActive: boolean;
  currentStep: number;
  totalSteps: number;
  startTour: () => void;
  nextStep: () => void;
  prevStep: () => void;
  skipTour: () => void;
  completeTour: () => void;
}

export function useTour(): UseTourReturn {
  const { isDesktop } = useViewport();
  const [isActive, setIsActive] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [dbChecked, setDbChecked] = useState(false);
  const [tourCompleted, setTourCompleted] = useState(true); // default true = jangan tampilkan
  const totalSteps = tourSteps.length;
  const isMounted = useRef(true);

  useEffect(() => {
    return () => { isMounted.current = false; };
  }, []);

  // ── Persist tour status ke DB + localStorage ──
  const persistTourStatus = useCallback(async (completed: boolean) => {
    try {
      localStorage.setItem(TOUR_COMPLETED_KEY, String(completed));
    } catch { /* ignore */ }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        await supabase
          .from('profiles')
          .update({ tour_completed: completed })
          .eq('id', user.id);
      }
    } catch { /* ignore */ }
  }, []);

  // ── Cek status dari DB saat mount (source of truth) ──
  useEffect(() => {
    let cancelled = false;

    const checkTourStatus = async () => {
      try {
        // Quick check localStorage dulu (cache)
        const cached = localStorage.getItem(TOUR_COMPLETED_KEY);
        if (cached === 'true') {
          if (!cancelled) {
            setTourCompleted(true);
            setDbChecked(true);
          }
          return;
        }

        // Kalau cache kosong atau false → verifikasi ke DB
        const { data: { user } } = await supabase.auth.getUser();
        if (!user || cancelled) return;

        const { data } = await supabase
          .from('profiles')
          .select('tour_completed')
          .eq('id', user.id)
          .single();

        if (cancelled) return;

        const completed = data?.tour_completed ?? false;
        setTourCompleted(completed);

        // Sinkronkan localStorage dengan DB
        try {
          localStorage.setItem(TOUR_COMPLETED_KEY, String(completed));
        } catch { /* ignore */ }
      } catch {
        // Fallback: anggap belum selesai agar tour bisa muncul
        if (!cancelled) setTourCompleted(false);
      } finally {
        if (!cancelled) setDbChecked(true);
      }
    };

    checkTourStatus();
    return () => { cancelled = true; };
  }, []);

  // ── Check if survey has been completed ──
  const isSurveyDone = useCallback((): boolean => {
    try {
      return localStorage.getItem(SURVEY_DONE_KEY) === 'true';
    } catch {
      return false;
    }
  }, []);

  // ── Coordinated auto-start setelah DB check selesai ──
  useEffect(() => {
    if (!dbChecked || !isDesktop || tourCompleted) return;

    if (isSurveyDone()) {
      const timer = setTimeout(() => {
        if (isMounted.current) {
          setIsActive(true);
          setCurrentStep(0);
        }
      }, 1000);
      return () => clearTimeout(timer);
    } else {
      let delayTimer: ReturnType<typeof setTimeout> | undefined;

      const handleSurveyDone = () => {
        delayTimer = setTimeout(() => {
          if (isMounted.current && !tourCompleted) {
            setIsActive(true);
            setCurrentStep(0);
          }
        }, 5000);
      };

      window.addEventListener('satset-survey-done', handleSurveyDone);
      return () => {
        window.removeEventListener('satset-survey-done', handleSurveyDone);
        if (delayTimer) clearTimeout(delayTimer);
      };
    }
  }, [dbChecked, isDesktop, tourCompleted, isSurveyDone]);

  // ── Listen for restart tour event (from ProfileMenu/Settings) ──
  useEffect(() => {
    const handleRestartTour = () => {
      if (isDesktop) {
        setTourCompleted(false);
        persistTourStatus(false);
        setIsActive(true);
        setCurrentStep(0);
      }
    };

    window.addEventListener('satset-restart-tour', handleRestartTour);
    return () => window.removeEventListener('satset-restart-tour', handleRestartTour);
  }, [isDesktop, persistTourStatus]);

  // ── Start tour manually ──
  const startTour = useCallback(() => {
    if (isDesktop) {
      setIsActive(true);
      setCurrentStep(0);
      setTourCompleted(false);
      persistTourStatus(false);
    }
  }, [isDesktop, persistTourStatus]);

  // ── Navigate to next step ──
  const nextStep = useCallback(() => {
    if (currentStep < totalSteps - 1) {
      setCurrentStep(prev => prev + 1);
    } else {
      setIsActive(false);
      setTourCompleted(true);
      persistTourStatus(true);
    }
  }, [currentStep, totalSteps, persistTourStatus]);

  // ── Navigate to previous step ──
  const prevStep = useCallback(() => {
    if (currentStep > 0) {
      setCurrentStep(prev => prev - 1);
    }
  }, [currentStep]);

  // ── Skip tour completely ──
  const skipTour = useCallback(() => {
    setIsActive(false);
    setTourCompleted(true);
    persistTourStatus(true);
  }, [persistTourStatus]);

  // ── Complete tour ──
  const completeTour = useCallback(() => {
    setIsActive(false);
    setTourCompleted(true);
    persistTourStatus(true);
  }, [persistTourStatus]);

  return {
    isActive,
    currentStep,
    totalSteps,
    startTour,
    nextStep,
    prevStep,
    skipTour,
    completeTour,
  };
}
