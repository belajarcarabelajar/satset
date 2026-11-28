import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import * as matchers from '@testing-library/jest-dom/matchers';
import StatusIndicator from '../StatusIndicator';

expect.extend(matchers);

describe('StatusIndicator Component', () => {
  it('should render Error state when hasError is true', () => {
    render(
      <StatusIndicator
        isGeneratingTitle={false}
        isGeneratingLabels={false}
        hasError={true}
      />
    );

    const badge = screen.getByLabelText(/error occurred/i);
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveAttribute('title', 'Error occurred');
    expect(badge.querySelector('svg')).toHaveClass('text-red-500');
  });

  it('should render Offline state when isOffline is true, even if generating AI', () => {
    render(
      <StatusIndicator
        isGeneratingTitle={true}
        isGeneratingLabels={false}
        isOffline={true}
      />
    );

    const badge = screen.getByLabelText(/offline/i);
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveAttribute('title', 'Offline');
    expect(badge.querySelector('svg')).toHaveClass('text-amber-500');
  });

  it('should render Generating Title state when isGeneratingTitle is true', () => {
    render(
      <StatusIndicator
        isGeneratingTitle={true}
        isGeneratingLabels={false}
      />
    );

    const badge = screen.getByLabelText(/generating title\.\.\./i);
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveAttribute('title', 'Generating title...');
    expect(badge.querySelector('svg')).toHaveClass('animate-spin');
  });

  it('should render Generating Labels state when isGeneratingLabels is true', () => {
    render(
      <StatusIndicator
        isGeneratingTitle={false}
        isGeneratingLabels={true}
      />
    );

    const badge = screen.getByLabelText(/generating labels\.\.\./i);
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveAttribute('title', 'Generating labels...');
    expect(badge.querySelector('svg')).toHaveClass('animate-spin');
  });

  it('should render Saving state when isSaving is true', () => {
    render(
      <StatusIndicator
        isGeneratingTitle={false}
        isGeneratingLabels={false}
        isSaving={true}
      />
    );

    const badge = screen.getByLabelText(/saving\.\.\./i);
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveAttribute('title', 'Saving...');
    expect(badge.querySelector('svg')).toHaveClass('animate-spin');
  });

  it('should render Idle/Saved state when all states are inactive', () => {
    render(
      <StatusIndicator
        isGeneratingTitle={false}
        isGeneratingLabels={false}
      />
    );

    const badge = screen.getByLabelText(/all changes saved/i);
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveAttribute('title', 'All changes saved');
    expect(badge.querySelector('svg')).toHaveClass('text-green-500');
  });
});
