import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import * as matchers from '@testing-library/jest-dom/matchers';
import LabelManager from '../LabelManager';
import type { Note } from '@/hooks/useNotes';

expect.extend(matchers);

const makeNote = (overrides: Partial<Note> = {}): Note => ({
  id: 'note-1',
  title: 'Test Note',
  content: '',
  timestamp: Date.now(),
  pinned: false,
  labels: [],
  archived: false,
  encrypted: true,
  ...overrides,
});

describe('LabelManager Component', () => {
  it('should render the Add Label button when less than 2 labels exist and input is not visible', () => {
    const note = makeNote({ labels: ['work'] });
    const setIsLabelInputVisible = vi.fn();
    const onAddLabel = vi.fn();
    const onRemoveLabel = vi.fn();

    render(
      <LabelManager
        note={note}
        isLabelInputVisible={false}
        setIsLabelInputVisible={setIsLabelInputVisible}
        onAddLabel={onAddLabel}
        onRemoveLabel={onRemoveLabel}
      />
    );

    const button = screen.getByRole('button', { name: /add manual label/i });
    expect(button).toBeInTheDocument();
  });

  it('should NOT render the Add Label button when 2 or more labels exist', () => {
    const note = makeNote({ labels: ['work', 'personal'] });
    const setIsLabelInputVisible = vi.fn();
    const onAddLabel = vi.fn();
    const onRemoveLabel = vi.fn();

    render(
      <LabelManager
        note={note}
        isLabelInputVisible={false}
        setIsLabelInputVisible={setIsLabelInputVisible}
        onAddLabel={onAddLabel}
        onRemoveLabel={onRemoveLabel}
      />
    );

    const button = screen.queryByRole('button', { name: /add manual label/i });
    expect(button).not.toBeInTheDocument();
  });

  it('should call setIsLabelInputVisible(true) when clicking the Add Label button', () => {
    const note = makeNote({ labels: [] });
    const setIsLabelInputVisible = vi.fn();
    const onAddLabel = vi.fn();
    const onRemoveLabel = vi.fn();

    render(
      <LabelManager
        note={note}
        isLabelInputVisible={false}
        setIsLabelInputVisible={setIsLabelInputVisible}
        onAddLabel={onAddLabel}
        onRemoveLabel={onRemoveLabel}
      />
    );

    const button = screen.getByRole('button', { name: /add manual label/i });
    fireEvent.click(button);

    expect(setIsLabelInputVisible).toHaveBeenCalledWith(true);
  });

  it('should render form input and Add button when isLabelInputVisible is true', () => {
    const note = makeNote({ labels: [] });
    const setIsLabelInputVisible = vi.fn();
    const onAddLabel = vi.fn();
    const onRemoveLabel = vi.fn();

    render(
      <LabelManager
        note={note}
        isLabelInputVisible={true}
        setIsLabelInputVisible={setIsLabelInputVisible}
        onAddLabel={onAddLabel}
        onRemoveLabel={onRemoveLabel}
      />
    );

    const input = screen.getByPlaceholderText(/label name\.\.\./i);
    const addButton = screen.getByRole('button', { name: /^add$/i });

    expect(input).toBeInTheDocument();
    expect(addButton).toBeInTheDocument();
    expect(addButton).toBeDisabled(); // Empty input should disable button
  });

  it('should call onAddLabel when submitting a non-empty, non-duplicate label', () => {
    const note = makeNote({ labels: ['work'] });
    const setIsLabelInputVisible = vi.fn();
    const onAddLabel = vi.fn();
    const onRemoveLabel = vi.fn();

    render(
      <LabelManager
        note={note}
        isLabelInputVisible={true}
        setIsLabelInputVisible={setIsLabelInputVisible}
        onAddLabel={onAddLabel}
        onRemoveLabel={onRemoveLabel}
      />
    );

    const input = screen.getByPlaceholderText(/label name\.\.\./i);
    fireEvent.change(input, { target: { value: 'personal' } });

    const addButton = screen.getByRole('button', { name: /^add$/i });
    expect(addButton).not.toBeDisabled();

    fireEvent.click(addButton);

    expect(onAddLabel).toHaveBeenCalledWith('personal');
    expect(setIsLabelInputVisible).toHaveBeenCalledWith(false);
  });

  it('should not submit duplicate labels', () => {
    const note = makeNote({ labels: ['work'] });
    const setIsLabelInputVisible = vi.fn();
    const onAddLabel = vi.fn();
    const onRemoveLabel = vi.fn();

    render(
      <LabelManager
        note={note}
        isLabelInputVisible={true}
        setIsLabelInputVisible={setIsLabelInputVisible}
        onAddLabel={onAddLabel}
        onRemoveLabel={onRemoveLabel}
      />
    );

    const input = screen.getByPlaceholderText(/label name\.\.\./i);
    fireEvent.change(input, { target: { value: 'work' } });

    const addButton = screen.getByRole('button', { name: /^add$/i });
    expect(addButton).toBeDisabled(); // Button should be disabled for duplicate
  });

  it('should cancel label addition and reset state when Escape key is pressed', () => {
    const note = makeNote({ labels: [] });
    const setIsLabelInputVisible = vi.fn();
    const onAddLabel = vi.fn();
    const onRemoveLabel = vi.fn();

    render(
      <LabelManager
        note={note}
        isLabelInputVisible={true}
        setIsLabelInputVisible={setIsLabelInputVisible}
        onAddLabel={onAddLabel}
        onRemoveLabel={onRemoveLabel}
      />
    );

    const input = screen.getByPlaceholderText(/label name\.\.\./i);
    fireEvent.change(input, { target: { value: 'temp' } });
    fireEvent.keyDown(input, { key: 'Escape' });

    expect(setIsLabelInputVisible).toHaveBeenCalledWith(false);
  });
});
