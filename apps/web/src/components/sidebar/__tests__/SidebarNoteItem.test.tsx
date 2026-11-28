import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import SidebarNoteItem from '../SidebarNoteItem';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

describe('SidebarNoteItem Component Tests', () => {
  const mockNote = {
    id: 'note-1',
    title: 'Test Note Title',
    content: '**Bold Content** preview text',
    timestamp: 1684782000000, // May 22, 2023
    pinned: false,
    labels: ['Work', 'Ideas'],
  };

  const defaultProps = {
    note: mockNote,
    activeNoteId: null,
    onNoteSelect: vi.fn(),
    onDeleteNote: vi.fn(),
    onTogglePinned: vi.fn(),
    selectedLabel: null,
    searchQuery: '',
    handleLabelClick: vi.fn(),
    isDarkMode: false,
  };

  it('renders note details correctly with stripped markdown content', () => {
    render(<SidebarNoteItem {...defaultProps} />);

    expect(screen.getByText('Test Note Title')).toBeInTheDocument();
    // Content markdown should be stripped (i.e. "**Bold Content**" becomes "Bold Content")
    expect(screen.getByText(/Bold Content preview text/i)).toBeInTheDocument();
    // Verify date year is rendered (works timezone-independently)
    expect(screen.getByText(/2023/)).toBeInTheDocument();
    // Verify labels are rendered
    expect(screen.getByText('Work')).toBeInTheDocument();
    expect(screen.getByText('Ideas')).toBeInTheDocument();
  });

  it('triggers onNoteSelect when clicking the note card', () => {
    const onNoteSelectMock = vi.fn();
    render(<SidebarNoteItem {...defaultProps} onNoteSelect={onNoteSelectMock} />);

    fireEvent.click(screen.getByText('Test Note Title'));
    expect(onNoteSelectMock).toHaveBeenCalledWith('note-1');
  });

  it('toggles pin status and stops propagation', () => {
    const onTogglePinnedMock = vi.fn();
    const onNoteSelectMock = vi.fn();
    render(
      <SidebarNoteItem
        {...defaultProps}
        onTogglePinned={onTogglePinnedMock}
        onNoteSelect={onNoteSelectMock}
      />
    );

    const pinBtn = document.querySelector('[data-tour="sidebar-pin-note"]')!;
    expect(pinBtn).toBeInTheDocument();
    fireEvent.click(pinBtn);

    expect(onTogglePinnedMock).toHaveBeenCalledWith('note-1');
    expect(onNoteSelectMock).not.toHaveBeenCalled();
  });

  it('renders pinned indicator and button correctly', () => {
    const pinnedNote = { ...mockNote, pinned: true };
    const onTogglePinnedMock = vi.fn();
    render(
      <SidebarNoteItem
        {...defaultProps}
        note={pinnedNote}
        onTogglePinned={onTogglePinnedMock}
      />
    );

    // Verify pinned indicator span inside title and pin button separately using CSS selectors
    const titlePinIndicator = document.querySelector('h3 span.text-blue-400');
    expect(titlePinIndicator).toBeInTheDocument();
    expect(titlePinIndicator).toHaveTextContent('📌');

    expect(screen.getByText('Test Note Title')).toBeInTheDocument();

    const pinBtn = document.querySelector('[data-tour="sidebar-pin-note"]')!;
    expect(pinBtn).toHaveTextContent('📌');
    fireEvent.click(pinBtn);
    expect(onTogglePinnedMock).toHaveBeenCalledWith('note-1');
  });

  it('triggers onDeleteNote and stops propagation', () => {
    const onDeleteNoteMock = vi.fn();
    const onNoteSelectMock = vi.fn();
    render(
      <SidebarNoteItem
        {...defaultProps}
        onDeleteNote={onDeleteNoteMock}
        onNoteSelect={onNoteSelectMock}
      />
    );

    const deleteBtn = document.querySelector('[data-tour="sidebar-delete-note"]')!;
    fireEvent.click(deleteBtn);

    expect(onDeleteNoteMock).toHaveBeenCalledWith('note-1');
    expect(onNoteSelectMock).not.toHaveBeenCalled();
  });

  it('triggers handleLabelClick and stops propagation', () => {
    const handleLabelClickMock = vi.fn();
    const onNoteSelectMock = vi.fn();
    render(
      <SidebarNoteItem
        {...defaultProps}
        handleLabelClick={handleLabelClickMock}
        onNoteSelect={onNoteSelectMock}
      />
    );

    const labelBtn = screen.getByText('Work');
    fireEvent.click(labelBtn);

    expect(handleLabelClickMock).toHaveBeenCalledWith('Work');
    expect(onNoteSelectMock).not.toHaveBeenCalled();
  });

  it('highlights selected label badge', () => {
    render(<SidebarNoteItem {...defaultProps} selectedLabel="Work" />);

    const labelBtn = screen.getByText('Work');
    expect(labelBtn).toHaveClass('bg-blue-500');
  });
});
