import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { QuickStartGuide } from '../QuickStartGuide';
import React from 'react';
import { quickStartSteps } from '@/lib/guideContent';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

describe('QuickStartGuide Component Tests', () => {
  it('renders section header and description', () => {
    render(<QuickStartGuide />);

    expect(screen.getByText('🚀 Mulai dalam 5 Menit')).toBeInTheDocument();
    expect(screen.getByText(/Ikuti langkah-langkah sederhana ini untuk membuat note pertama Anda/i)).toBeInTheDocument();
  });

  it('renders all quick start steps from guideContent', () => {
    render(<QuickStartGuide />);

    quickStartSteps.forEach((step) => {
      // Check step number badge is rendered
      expect(screen.getByText(step.number.toString())).toBeInTheDocument();
      // Check title is rendered
      expect(screen.getByText(step.title)).toBeInTheDocument();
      // Check description is rendered
      expect(screen.getByText(step.description)).toBeInTheDocument();
      // Check step icon is rendered
      expect(screen.getByText(step.icon)).toBeInTheDocument();
    });
  });

  it('renders congratulations card at the bottom', () => {
    render(<QuickStartGuide />);

    expect(screen.getByText('Selamat! 🎉')).toBeInTheDocument();
    expect(screen.getByText(/Setelah menyelesaikan 5 langkah di atas, Anda sudah siap menggunakan/i)).toBeInTheDocument();
  });
});
