import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import OnboardingSurveyDialog from '../OnboardingSurveyDialog';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

// Mock Dialog to bypass Radix UI JSDOM constraints
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open, onOpenChange }: { children: React.ReactNode; open: boolean; onOpenChange?: (open: boolean) => void }) => {
    if (!open) return null;
    return (
      <div data-testid="dialog">
        <button data-testid="dialog-close-mock" onClick={() => onOpenChange?.(false)}>Mock Close</button>
        {children}
      </div>
    );
  },
  DialogContent: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div data-testid="dialog-content" className={className}>
      {children}
    </div>
  ),
  DialogDescription: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="dialog-description">{children}</div>
  ),
  DialogFooter: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div data-testid="dialog-footer" className={className}>
      {children}
    </div>
  ),
  DialogHeader: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="dialog-header">{children}</div>
  ),
  DialogTitle: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div data-testid="dialog-title" className={className}>{children}</div>
  ),
}));

interface ButtonMockProps {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: string;
  size?: string;
}

interface InputMockProps {
  placeholder?: string;
  value?: string;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  className?: string;
  autoFocus?: boolean;
}

// Mock Buttons and Inputs to simplify test markup checking
vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled, variant, size }: ButtonMockProps) => (
    <button onClick={onClick} disabled={disabled} data-variant={variant} data-size={size}>
      {children}
    </button>
  ),
}));

vi.mock('@/components/ui/input', () => ({
  Input: ({ placeholder, value, onChange, className, autoFocus }: InputMockProps) => (
    <input
      placeholder={placeholder}
      value={value}
      onChange={onChange}
      className={className}
      autoFocus={autoFocus}
      data-testid="survey-input-other"
    />
  ),
}));

// Mock useOnboarding hook
const mockSubmitSurvey = vi.fn();
const mockSkipOnboarding = vi.fn();

vi.mock('@/hooks/useOnboarding', () => ({
  INITIAL_SURVEY_DATA: {
    user_role: '',
    user_role_other: '',
    usage_goal: [],
    usage_goal_other: '',
    experience_level: '',
    discovery_source: '',
    discovery_source_other: '',
  },
  useOnboarding: () => ({
    showOnboarding: true,
    submitSurvey: mockSubmitSurvey,
    skipOnboarding: mockSkipOnboarding,
  }),
}));

describe('OnboardingSurveyDialog - Comprehensive Questionnaire Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.setConfig({ testTimeout: 15000 });
  });

  it('renders welcomed step 0 initially', () => {
    render(<OnboardingSurveyDialog />);
    expect(screen.getByText('Selamat datang di Satset! 🎉')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mulai' })).toBeInTheDocument();
  });

  it('navigates step-by-step through standard flow and calls submitSurvey', async () => {
    render(<OnboardingSurveyDialog />);

    // Step 0: Welcome
    expect(screen.getByText('Selamat datang di Satset! 🎉')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mulai' }));

    // Step 1: Role
    expect(screen.getByText('Kamu seorang... 🙋')).toBeInTheDocument();
    const lanjutBtn = screen.getByRole('button', { name: 'Lanjut' });
    expect(lanjutBtn).toBeDisabled();

    // Select role
    fireEvent.click(screen.getByText('🎓 Mahasiswa'));
    expect(lanjutBtn).not.toBeDisabled();
    fireEvent.click(lanjutBtn);

    // Step 2: Goals (multi-select)
    expect(screen.getByText('Tujuan utamamu? 🎯')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lanjut' })).toBeDisabled();

    // Select 1 goal
    fireEvent.click(screen.getByText(/Catatan kuliah \/ sekolah/));
    expect(screen.getByRole('button', { name: 'Lanjut' })).not.toBeDisabled();

    // Select 2 more goals to reach maximum 3
    fireEvent.click(screen.getByText(/Belajar mandiri/));
    fireEvent.click(screen.getByText(/Produktivitas kerja/));
    expect(screen.getByText('Maksimal 3 pilihan tercapai')).toBeInTheDocument();

    // Verify other goals buttons are disabled
    const searchOption = screen.getByText(/Riset & referensi/).closest('button');
    expect(searchOption).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));

    // Step 3: Experience
    expect(screen.getByText('Pengalaman notetaking app? 📝')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lanjut' })).toBeDisabled();

    fireEvent.click(screen.getByText('🔄 Pernah pakai (Notion, Obsidian, dll)'));
    expect(screen.getByRole('button', { name: 'Lanjut' })).not.toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));

    // Step 4: Discovery
    expect(screen.getByText('Tahu Satset dari mana? 🔍')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lanjut' })).toBeDisabled();

    fireEvent.click(screen.getByText('📱 Media sosial'));
    expect(screen.getByRole('button', { name: 'Lanjut' })).not.toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));

    // Step 5: Done
    expect(screen.getByText('Siap! 🚀')).toBeInTheDocument();
    const doneBtn = screen.getByRole('button', { name: 'Mulai Mencatat!' });
    expect(doneBtn).toBeInTheDocument();

    fireEvent.click(doneBtn);

    await waitFor(() => {
      expect(mockSubmitSurvey).toHaveBeenCalledTimes(1);
      expect(mockSubmitSurvey).toHaveBeenCalledWith(
        {
          user_role: 'mahasiswa',
          user_role_other: '',
          usage_goal: ['catatan-kuliah', 'belajar-mandiri', 'kerja'],
          usage_goal_other: '',
          experience_level: 'pernah-app-lain',
          discovery_source: 'sosmed',
          discovery_source_other: '',
        },
        1
      );
    });
  }, 30000);

  it('supports "Lainnya" other options custom text inputs across steps', async () => {
    render(<OnboardingSurveyDialog />);

    // Step 0 -> Step 1
    fireEvent.click(screen.getByRole('button', { name: 'Mulai' }));

    // Select "Lainnya" role
    fireEvent.click(screen.getByText('✨ Lainnya'));
    expect(screen.getByRole('button', { name: 'Lanjut' })).toBeDisabled();

    const roleInput = screen.getByPlaceholderText('Sebutkan peranmu, misal: researcher, content creator...');
    fireEvent.change(roleInput, { target: { value: 'Designer' } });
    expect(screen.getByRole('button', { name: 'Lanjut' })).not.toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));

    // Step 2: Goal -> select "Lainnya"
    fireEvent.click(screen.getByText('✨ Lainnya'));
    expect(screen.getByRole('button', { name: 'Lanjut' })).toBeDisabled();

    const goalInput = screen.getByPlaceholderText('Tujuan lainnya...');
    fireEvent.change(goalInput, { target: { value: 'Membaca Buku' } });
    expect(screen.getByRole('button', { name: 'Lanjut' })).not.toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));

    // Step 3: Experience
    fireEvent.click(screen.getByText('⚡ Sudah terbiasa / power user'));
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));

    // Step 4: Discovery -> select "Lainnya"
    fireEvent.click(screen.getByText('✨ Lainnya'));
    expect(screen.getByRole('button', { name: 'Lanjut' })).toBeDisabled();

    const discoveryInput = screen.getByPlaceholderText('Dari mana?');
    fireEvent.change(discoveryInput, { target: { value: 'TikTok' } });
    expect(screen.getByRole('button', { name: 'Lanjut' })).not.toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));

    // Step 5: Done
    fireEvent.click(screen.getByRole('button', { name: 'Mulai Mencatat!' }));

    await waitFor(() => {
      expect(mockSubmitSurvey).toHaveBeenCalledWith(
        {
          user_role: 'lainnya',
          user_role_other: 'Designer',
          usage_goal: ['lainnya'],
          usage_goal_other: 'Membaca Buku',
          experience_level: 'power-user',
          discovery_source: 'lainnya',
          discovery_source_other: 'TikTok',
        },
        1
      );
    });
  }, 30000);

  it('displays skip confirmation and allows canceling or completing skip action', async () => {
    render(<OnboardingSurveyDialog />);

    // Go to Step 1
    fireEvent.click(screen.getByRole('button', { name: 'Mulai' }));

    // Request skip
    const lewatiBtn = screen.getByRole('button', { name: 'Lewati' });
    fireEvent.click(lewatiBtn);

    expect(screen.getByText('Yakin mau lewati?')).toBeInTheDocument();

    // Cancel skip
    fireEvent.click(screen.getByRole('button', { name: 'Kembali ke Survey' }));
    expect(screen.queryByText('Yakin mau lewati?')).not.toBeInTheDocument();
    expect(screen.getByText('Kamu seorang... 🙋')).toBeInTheDocument();

    // Request skip again and proceed
    fireEvent.click(screen.getByRole('button', { name: 'Lewati' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lewati Saja' }));

    await waitFor(() => {
      expect(mockSkipOnboarding).toHaveBeenCalledTimes(1);
    });
  }, 30000);

  it('triggers skip dialog confirmation when Dialog onOpenChange(false) callback is called', () => {
    render(<OnboardingSurveyDialog />);

    // Go to Step 1
    fireEvent.click(screen.getByRole('button', { name: 'Mulai' }));

    // Trigger mock dialog close button
    fireEvent.click(screen.getByTestId('dialog-close-mock'));

    expect(screen.getByText('Yakin mau lewati?')).toBeInTheDocument();
  });
});
