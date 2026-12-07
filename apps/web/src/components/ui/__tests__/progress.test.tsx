import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import '@testing-library/jest-dom';
import { Progress } from '@/components/ui/progress';

describe('Progress', () => {
  it('colours the bar with indicatorClassName, so a full limit can show red', () => {
    render(<Progress value={100} indicatorClassName="bg-destructive" />);
    const bar = screen.getByRole('progressbar');
    expect(bar.firstElementChild).toHaveClass('bg-destructive');
    expect(bar.firstElementChild).not.toHaveClass('bg-primary');
  });

  it('does not pass indicatorClassName to the DOM', () => {
    render(<Progress value={50} indicatorClassName="bg-yellow-500" />);
    expect(screen.getByRole('progressbar')).not.toHaveAttribute('indicatorclassname');
  });

  it('keeps the primary colour when no indicatorClassName is given', () => {
    render(<Progress value={50} />);
    expect(screen.getByRole('progressbar').firstElementChild).toHaveClass('bg-primary');
  });
});
