import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ComparisonTable } from '../ComparisonTable';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

// Mock the pricing data to ensure deterministic tests
vi.mock('../PricingData', () => ({
  FEATURE_SECTIONS: [
    {
      category: 'Core Features',
      features: [
        { feature: 'Feature A', free: true, pro: true, team: true },
        { feature: 'Feature B', free: false, pro: true, team: true },
        { feature: 'Storage Limit', free: '1 GB', pro: '10 GB', team: 'Unlimited' },
      ],
    },
    {
      category: 'Advanced Features',
      features: [
        { feature: 'Feature C', free: false, pro: false, team: true },
      ],
    },
  ],
}));

describe('ComparisonTable Component Tests', () => {
  it('renders the table and column headers correctly', () => {
    render(<ComparisonTable />);
    expect(screen.getByRole('heading', { name: /Compare Features/i })).toBeInTheDocument();
    
    const headers = screen.getAllByRole('columnheader');
    expect(headers).toHaveLength(4);
    expect(headers[0]).toHaveTextContent('Features');
    expect(headers[1]).toHaveTextContent('Free');
    expect(headers[2]).toHaveTextContent('Pro');
    expect(headers[3]).toHaveTextContent('Team');
  });

  it('renders section categories correctly', () => {
    render(<ComparisonTable />);
    // Categories are rendered in a full-width table cell
    expect(screen.getByText('Core Features')).toBeInTheDocument();
    expect(screen.getByText('Advanced Features')).toBeInTheDocument();
  });

  it('renders feature names correctly', () => {
    render(<ComparisonTable />);
    expect(screen.getByText('Feature A')).toBeInTheDocument();
    expect(screen.getByText('Feature B')).toBeInTheDocument();
    expect(screen.getByText('Storage Limit')).toBeInTheDocument();
    expect(screen.getByText('Feature C')).toBeInTheDocument();
  });

  it('renders string values correctly', () => {
    render(<ComparisonTable />);
    expect(screen.getByText('1 GB')).toBeInTheDocument();
    expect(screen.getByText('10 GB')).toBeInTheDocument();
    expect(screen.getByText('Unlimited')).toBeInTheDocument();
  });

  it('renders boolean values as SVG icons', () => {
    const { container } = render(<ComparisonTable />);
    
    // Feature A: 3 true (checks)
    // Feature B: 1 false (cross), 2 true (checks)
    // Storage: strings
    // Feature C: 2 false (cross), 1 true (checks)
    // Total true: 3 + 2 + 1 = 6 checks
    // Total false: 0 + 1 + 2 = 3 crosses
    
    // Lucide icons render as SVG with standard classes.
    // Check icons have text-green-500, X icons have text-gray-300 / text-gray-600
    const checks = container.querySelectorAll('.text-green-500');
    expect(checks.length).toBe(6);

    const crosses = container.querySelectorAll('.text-gray-300, .text-gray-600');
    expect(crosses.length).toBe(3);
  });
});
