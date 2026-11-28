/**
 * @file OnboardingSurveyDialog.tsx
 * @description Multi-step onboarding survey dialog shown to new users on their
 * first session.  Collects role, usage goals (up to 3), experience level, and
 * discovery source.  Results are persisted via `useOnboarding` which writes to
 * the `onboarding_surveys` Supabase table.
 *
 * Key exports:
 * - `OnboardingSurveyDialog` (default) — five-step modal survey
 *
 * Internal helpers:
 * - `SelectOption` — single-select radio-style button
 * - `MultiSelectOption` — multi-select checkbox-style button
 *
 * Related modules:
 * - `@/hooks/useOnboarding` — state machine, submit / skip handlers
 * - `SURVEY_VERSION` — incremented when breaking changes are made to the schema
 */

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useOnboarding, INITIAL_SURVEY_DATA, type SurveyData } from '@/hooks/useOnboarding';

/** Survey schema version — increment when adding/removing questions. */
const SURVEY_VERSION = 1;
/** Maximum number of goals the user can select in step 2. */
const MAX_GOALS = 3;

// ---- Survey Configuration ----
const ROLE_OPTIONS = [
  { value: 'pelajar', label: '🎒 Pelajar SMA/SMK' },
  { value: 'mahasiswa', label: '🎓 Mahasiswa' },
  { value: 'guru', label: '👩‍🏫 Guru / Dosen' },
  { value: 'profesional', label: '💼 Profesional' },
  { value: 'lainnya', label: '✨ Lainnya' },
];

const GOAL_OPTIONS = [
  { value: 'belajar-mandiri', label: '📚 Belajar mandiri' },
  { value: 'catatan-kuliah', label: '🏫 Catatan kuliah / sekolah' },
  { value: 'riset', label: '🔬 Riset & referensi' },
  { value: 'kerja', label: '💼 Produktivitas kerja' },
  { value: 'journaling', label: '📝 Journaling / refleksi' },
  { value: 'lainnya', label: '✨ Lainnya' },
];

const EXPERIENCE_OPTIONS = [
  { value: 'baru-pertama', label: '🌱 Baru pertama kali pakai app catatan' },
  { value: 'pernah-app-lain', label: '🔄 Pernah pakai (Notion, Obsidian, dll)' },
  { value: 'power-user', label: '⚡ Sudah terbiasa / power user' },
];

const DISCOVERY_OPTIONS = [
  { value: 'teman', label: '👥 Rekomendasi teman' },
  { value: 'google', label: '🔍 Pencarian Google' },
  { value: 'sosmed', label: '📱 Media sosial' },
  { value: 'komunitas', label: '🏘️ Komunitas / forum' },
  { value: 'lainnya', label: '✨ Lainnya' },
];

// ---- Reusable Selection Components ----

/**
 * Single-select option button used on steps 1, 3, and 4.
 *
 * Renders a full-width bordered button with active/inactive visual styles.
 */
function SelectOption({
  selected,
  label,
  onClick,
}: {
  selected: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left px-4 py-3 rounded-lg border-2 transition-all text-sm ${
        selected
          ? 'border-blue-500 bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-medium'
          : 'border-gray-200 dark:border-gray-700 hover:border-blue-300 dark:hover:border-blue-700 hover:bg-gray-50 dark:hover:bg-gray-800'
      }`}
    >
      {label}
    </button>
  );
}

/**
 * Multi-select option button with a checkbox indicator used on step 2 (goals).
 *
 * Becomes disabled when `MAX_GOALS` is reached and the option is not already
 * selected, preventing the user from selecting more than the allowed maximum.
 */
function MultiSelectOption({
  selected,
  label,
  onClick,
  disabled,
}: {
  selected: boolean;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`w-full text-left px-4 py-3 rounded-lg border-2 transition-all text-sm ${
        selected
          ? 'border-blue-500 bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-medium'
          : disabled
            ? 'border-gray-100 dark:border-gray-800 text-gray-400 dark:text-gray-600 cursor-not-allowed'
            : 'border-gray-200 dark:border-gray-700 hover:border-blue-300 dark:hover:border-blue-700 hover:bg-gray-50 dark:hover:bg-gray-800'
      }`}
    >
      <span className="flex items-center gap-2">
        <span
          className={`inline-flex items-center justify-center w-5 h-5 rounded border-2 text-xs transition-colors ${
            selected
              ? 'bg-blue-500 border-blue-500 text-white'
              : 'border-gray-300 dark:border-gray-600'
          }`}
        >
          {selected ? '✓' : ''}
        </span>
        {label}
      </span>
    </button>
  );
}

// ---- Main Component ----

/**
 * Multi-step onboarding survey dialog.
 *
 * Shown automatically on first login via `useOnboarding().showOnboarding`.
 * Steps:
 * - **0** — Welcome screen
 * - **1** — User role (single-select)
 * - **2** — Usage goals (multi-select, max 3)
 * - **3** — Notetaking experience level (single-select)
 * - **4** — Discovery source (single-select)
 * - **5** — Thank-you / completion screen
 *
 * Navigation: "Lanjut" advances the step; "Kembali" goes back; "Lewati" requests
 * a skip-confirmation overlay before dismissing.
 */
export default function OnboardingSurveyDialog() {
  const { showOnboarding, submitSurvey, skipOnboarding } = useOnboarding();
  const [step, setStep] = useState(0);
  const [data, setData] = useState<SurveyData>({ ...INITIAL_SURVEY_DATA });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSkipConfirm, setShowSkipConfirm] = useState(false);

  const TOTAL_STEPS = 5; // 0=welcome, 1-4=questions, 5=done

  const canProceed = (): boolean => {
    switch (step) {
      case 0: return true;
      case 1: return data.user_role !== '' && (data.user_role !== 'lainnya' || data.user_role_other.trim() !== '');
      case 2: return data.usage_goal.length > 0 && (
        !data.usage_goal.includes('lainnya') || data.usage_goal_other.trim() !== ''
      );
      case 3: return data.experience_level !== '';
      case 4: return data.discovery_source !== '' && (data.discovery_source !== 'lainnya' || data.discovery_source_other.trim() !== '');
      case 5: return true;
      default: return true;
    }
  };

  const handleNext = async () => {
    if (step < TOTAL_STEPS) {
      setStep((s) => s + 1);
    } else {
      setIsSubmitting(true);
      await submitSurvey(data, SURVEY_VERSION);
      setIsSubmitting(false);
    }
  };

  const handleSkipRequest = () => {
    setShowSkipConfirm(true);
  };

  const handleSkipConfirm = async () => {
    setIsSubmitting(true);
    await skipOnboarding();
    setIsSubmitting(false);
  };

  const handleSkipCancel = () => {
    setShowSkipConfirm(false);
  };

  const handleGoalToggle = (value: string) => {
    setData((prev) => {
      if (prev.usage_goal.includes(value)) {
        return { ...prev, usage_goal: prev.usage_goal.filter((g) => g !== value) };
      }
      if (prev.usage_goal.length >= MAX_GOALS) return prev;
      return { ...prev, usage_goal: [...prev.usage_goal, value] };
    });
  };

  if (!showOnboarding) return null;

  return (
    <Dialog open={showOnboarding} onOpenChange={(open) => {
      if (!open && !isSubmitting) handleSkipRequest();
    }}>
      <DialogContent className="sm:max-w-lg" onPointerDownOutside={(e) => e.preventDefault()}>

        {/* ---- Skip Confirmation Overlay ---- */}
        {showSkipConfirm && (
          <>
            <DialogHeader>
              <DialogTitle>Yakin mau lewati?</DialogTitle>
              <DialogDescription className="text-base pt-2">
                Survey ini cuma 4 pertanyaan singkat dan membantu kami
                memberikan pengalaman yang lebih baik untukmu.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="flex-row justify-end gap-2 sm:justify-end pt-4">
              <Button
                variant="ghost"
                onClick={handleSkipCancel}
                disabled={isSubmitting}
              >
                Kembali ke Survey
              </Button>
              <Button
                variant="destructive"
                onClick={handleSkipConfirm}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Menyimpan...' : 'Lewati Saja'}
              </Button>
            </DialogFooter>
          </>
        )}

        {/* ---- Step 0: Welcome ---- */}
        {!showSkipConfirm && step === 0 && (
          <>
            <DialogHeader>
              <DialogTitle className="text-2xl">
                {"Selamat datang di Satset! 🎉"}
              </DialogTitle>
              <DialogDescription className="text-base pt-2">
                Sebelum mulai, bantu kami mengenal kamu lebih baik agar pengalaman
                Satset bisa lebih personal. Cuma 4 pertanyaan singkat!
              </DialogDescription>
            </DialogHeader>
          </>
        )}

        {/* ---- Step 1: Role ---- */}
        {!showSkipConfirm && step === 1 && (
          <>
            <DialogHeader>
              <DialogTitle>{"Kamu seorang... 🙋"}</DialogTitle>
              <DialogDescription>Pilih yang paling sesuai</DialogDescription>
            </DialogHeader>
            <div className="space-y-2 py-4 max-h-[50vh] overflow-y-auto">
              {ROLE_OPTIONS.map((opt) => (
                <SelectOption
                  key={opt.value}
                  selected={data.user_role === opt.value}
                  label={opt.label}
                  onClick={() => setData((d) => ({ ...d, user_role: opt.value }))}
                />
              ))}
            </div>
            {data.user_role === 'lainnya' && (
              <Input
                placeholder="Sebutkan peranmu, misal: researcher, content creator..."
                value={data.user_role_other}
                onChange={(e) => setData((d) => ({ ...d, user_role_other: e.target.value }))}
                className="mt-2"
                autoFocus
              />
            )}
          </>
        )}

        {/* ---- Step 2: Goals (multi-select, max 3) ---- */}
        {!showSkipConfirm && step === 2 && (
          <>
            <DialogHeader>
              <DialogTitle>{"Tujuan utamamu? 🎯"}</DialogTitle>
              <DialogDescription>Boleh pilih lebih dari satu (maks. {MAX_GOALS})</DialogDescription>
            </DialogHeader>
            <div className="space-y-2 py-4 max-h-[50vh] overflow-y-auto">
              {GOAL_OPTIONS.map((opt) => (
                <MultiSelectOption
                  key={opt.value}
                  selected={data.usage_goal.includes(opt.value)}
                  label={opt.label}
                  onClick={() => handleGoalToggle(opt.value)}
                  disabled={!data.usage_goal.includes(opt.value) && data.usage_goal.length >= MAX_GOALS}
                />
              ))}
            </div>
            {data.usage_goal.length >= MAX_GOALS && (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                Maksimal {MAX_GOALS} pilihan tercapai
              </p>
            )}
            {data.usage_goal.includes('lainnya') && (
              <Input
                placeholder="Tujuan lainnya..."
                value={data.usage_goal_other}
                onChange={(e) => setData((d) => ({ ...d, usage_goal_other: e.target.value }))}
                className="mt-2"
                autoFocus
              />
            )}
          </>
        )}

        {/* ---- Step 3: Experience ---- */}
        {!showSkipConfirm && step === 3 && (
          <>
            <DialogHeader>
              <DialogTitle>{"Pengalaman notetaking app? 📝"}</DialogTitle>
              <DialogDescription>
                Ini membantu kami menyesuaikan panduan untukmu
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2 py-4 max-h-[50vh] overflow-y-auto">
              {EXPERIENCE_OPTIONS.map((opt) => (
                <SelectOption
                  key={opt.value}
                  selected={data.experience_level === opt.value}
                  label={opt.label}
                  onClick={() => setData((d) => ({ ...d, experience_level: opt.value }))}
                />
              ))}
            </div>
          </>
        )}

        {/* ---- Step 4: Discovery ---- */}
        {!showSkipConfirm && step === 4 && (
          <>
            <DialogHeader>
              <DialogTitle>{"Tahu Satset dari mana? 🔍"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-2 py-4 max-h-[50vh] overflow-y-auto">
              {DISCOVERY_OPTIONS.map((opt) => (
                <SelectOption
                  key={opt.value}
                  selected={data.discovery_source === opt.value}
                  label={opt.label}
                  onClick={() => setData((d) => ({ ...d, discovery_source: opt.value }))}
                />
              ))}
            </div>
            {data.discovery_source === 'lainnya' && (
              <Input
                placeholder="Dari mana?"
                value={data.discovery_source_other}
                onChange={(e) => setData((d) => ({ ...d, discovery_source_other: e.target.value }))}
                className="mt-2"
                autoFocus
              />
            )}
          </>
        )}

        {/* ---- Step 5: Thank you ---- */}
        {!showSkipConfirm && step === 5 && (
          <>
            <DialogHeader>
              <DialogTitle className="text-2xl">{"Siap! 🚀"}</DialogTitle>
              <DialogDescription className="text-base pt-2">
                Terima kasih sudah berbagi. Sekarang waktunya mulai mencatat
                dengan cara yang lebih efektif!
              </DialogDescription>
            </DialogHeader>
          </>
        )}

        {/* ---- Progress Indicator (4 question dots only) ---- */}
        {!showSkipConfirm && (
          <div className="flex justify-center gap-1.5 py-2">
            {[1, 2, 3, 4].map((questionStep) => (
              <div
                key={questionStep}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  questionStep === step
                    ? 'w-6 bg-blue-500'
                    : questionStep < step
                      ? 'w-1.5 bg-blue-300 dark:bg-blue-700'
                      : 'w-1.5 bg-gray-200 dark:bg-gray-700'
                }`}
              />
            ))}
          </div>
        )}

        {/* ---- Navigation ---- */}
        {!showSkipConfirm && (
          <DialogFooter className="flex-row justify-between gap-2 sm:justify-between">
            <div>
              {step > 0 && step <= 4 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setStep((s) => s - 1)}
                  disabled={isSubmitting}
                >
                  Kembali
                </Button>
              )}
            </div>
            <div className="flex gap-2">
              {step >= 1 && step <= 4 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleSkipRequest}
                  disabled={isSubmitting}
                >
                  Lewati
                </Button>
              )}
              <Button
                onClick={handleNext}
                disabled={!canProceed() || isSubmitting}
              >
                {isSubmitting
                  ? 'Menyimpan...'
                  : step === 0
                    ? 'Mulai'
                    : step === TOTAL_STEPS
                      ? 'Mulai Mencatat!'
                      : 'Lanjut'}
              </Button>
            </div>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
