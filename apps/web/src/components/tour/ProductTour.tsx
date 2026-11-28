/**
 * @file ProductTour.tsx
 * @description Interactive guided product tour overlay rendered via a React
 * portal onto `document.body`. Highlights target DOM elements with a spotlight
 * cutout SVG mask and positions a tooltip card adjacent to the highlighted
 * element. Handles viewport-aware tooltip placement (above / below / left /
 * right) with viewport clamping, and gracefully falls back when a target
 * element is not found in the DOM.
 *
 * Tour step data is sourced from {@link tourSteps} in `./tourSteps`.
 *
 * Exported: {@link ProductTour} (default export)
 *
 * @module components/tour
 */

import { useEffect, useState, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { tourSteps } from './tourSteps';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** Props for the {@link ProductTour} component. */
interface ProductTourProps {
  /** Zero-based index of the currently active tour step. */
  currentStep: number;
  /** Total number of steps in the tour. */
  totalSteps: number;
  /** Advances to the next step. */
  onNext: () => void;
  /** Returns to the previous step. */
  onPrev: () => void;
  /** Exits the tour early without completing it. */
  onSkip: () => void;
  /** Called when the user completes the final step. */
  onComplete: () => void;
}

/** Bounding rectangle of the highlighted target element (with padding). */
interface TargetPosition {
  top: number;
  left: number;
  width: number;
  height: number;
}

/**
 * Interactive product tour overlay.
 *
 * Renders a semi-transparent backdrop with an SVG spotlight cutout that frames
 * the target element, plus a floating tooltip card. The tooltip is positioned
 * using a two-phase measurement approach (render off-screen → measure → reposition)
 * to avoid layout-thrashing.
 *
 * When the target element is absent, a centered fallback dialog is shown with
 * a warning that the element is unavailable.
 *
 * @param props - {@link ProductTourProps}
 */
const ProductTour = ({
  currentStep,
  totalSteps,
  onNext,
  onPrev,
  onSkip,
  onComplete,
}: ProductTourProps) => {
  const [targetPosition, setTargetPosition] = useState<TargetPosition | null>(null);
  const [tooltipPosition, setTooltipPosition] = useState<{ top: number; left: number } | null>(null);
  const [targetMissing, setTargetMissing] = useState(false);
  const [tooltipMeasured, setTooltipMeasured] = useState(false);
  const tooltipRef = useRef<HTMLDivElement>(null);

  const step = tourSteps[currentStep];
  const isFirstStep = currentStep === 0;
  const isLastStep = currentStep === totalSteps - 1;

  // Calculate best position based on available space in all directions
  const calculateBestPosition = useCallback((
    targetRect: DOMRect,
    tooltipWidth: number,
    tooltipHeight: number
  ): { top: number; left: number } => {
    const spacing = 16; // Space between target and tooltip
    const viewportPadding = 16; // Minimum distance from viewport edges
    const viewport = {
      width: window.innerWidth,
      height: window.innerHeight,
    };

    // Calculate available space in each direction
    const spaceAbove = targetRect.top - viewportPadding;
    const spaceBelow = viewport.height - targetRect.bottom - viewportPadding;
    const spaceLeft = targetRect.left - viewportPadding;
    const spaceRight = viewport.width - targetRect.right - viewportPadding;

    // Build candidates: direction, available space, and whether tooltip fits
    const candidates = [
      { dir: 'below', space: spaceBelow, fits: spaceBelow >= tooltipHeight + spacing },
      { dir: 'above', space: spaceAbove, fits: spaceAbove >= tooltipHeight + spacing },
      { dir: 'right', space: spaceRight, fits: spaceRight >= tooltipWidth + spacing },
      { dir: 'left', space: spaceLeft, fits: spaceLeft >= tooltipWidth + spacing },
    ];

    // Prefer directions that fit; among those, pick the one with most space
    const fitting = candidates.filter(c => c.fits).sort((a, b) => b.space - a.space);
    const best = fitting[0] || candidates.sort((a, b) => b.space - a.space)[0];

    let top: number;
    let left: number;

    switch (best.dir) {
      case 'below':
        top = targetRect.bottom + spacing;
        left = targetRect.left + targetRect.width / 2 - tooltipWidth / 2;
        break;
      case 'above':
        top = targetRect.top - tooltipHeight - spacing;
        left = targetRect.left + targetRect.width / 2 - tooltipWidth / 2;
        break;
      case 'right':
        top = targetRect.top + targetRect.height / 2 - tooltipHeight / 2;
        left = targetRect.right + spacing;
        break;
      case 'left':
        top = targetRect.top + targetRect.height / 2 - tooltipHeight / 2;
        left = targetRect.left - tooltipWidth - spacing;
        break;
      default:
        // Fallback to below
        top = targetRect.bottom + spacing;
        left = targetRect.left + targetRect.width / 2 - tooltipWidth / 2;
    }

    // Final viewport clamping to ensure tooltip stays within screen bounds
    top = Math.max(viewportPadding, Math.min(top, viewport.height - tooltipHeight - viewportPadding));
    left = Math.max(viewportPadding, Math.min(left, viewport.width - tooltipWidth - viewportPadding));

    return { top, left };
  }, []);

  // Calculate target element position and tooltip position
  const updatePosition = useCallback(() => {
    if (!step) return;

    const targetElement = document.querySelector(step.target);
    if (!targetElement) {
      // Element not found - show fallback UI instead of auto-skipping
      setTargetMissing(true);
      setTargetPosition(null);
      setTooltipPosition(null);
      setTooltipMeasured(false);
      return;
    }

    // Element found - clear missing state
    setTargetMissing(false);

    const rect = targetElement.getBoundingClientRect();
    const padding = 8; // Padding around the highlighted element

    setTargetPosition({
      top: rect.top - padding,
      left: rect.left - padding,
      width: rect.width + padding * 2,
      height: rect.height + padding * 2,
    });

    // Phase 1: Render tooltip off-screen to measure its dimensions
    // This will trigger a re-render, and we'll measure in useEffect
    if (!tooltipMeasured) {
      // Initially position tooltip off-screen for measurement
      setTooltipPosition({ top: -9999, left: -9999 });
    } else {
      // Phase 2: Use measured dimensions to calculate final position
      if (tooltipRef.current) {
        const tooltipRect = tooltipRef.current.getBoundingClientRect();
        const tooltipWidth = tooltipRect.width;
        const tooltipHeight = tooltipRect.height;

        const position = calculateBestPosition(rect, tooltipWidth, tooltipHeight);
        setTooltipPosition(position);
      }
    }
  }, [step, tooltipMeasured, calculateBestPosition]);

  // Measure tooltip dimensions after initial render
  useEffect(() => {
    if (!tooltipMeasured && tooltipRef.current && tooltipPosition) {
      // Wait for next frame to ensure dimensions are accurate
      requestAnimationFrame(() => {
        setTooltipMeasured(true);
        // Trigger position recalculation with measured dimensions
        updatePosition();
      });
    }
  }, [tooltipPosition, tooltipMeasured, updatePosition]);

  // Reset measurement state when step changes
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional state reset on step change
    setTooltipMeasured(false);
    setTargetMissing(false);
  }, [currentStep]);

  // Update position on mount, step change, resize, and scroll
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing position from DOM measurements
    updatePosition();

    let rafId: number | null = null;
    const handleUpdate = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        updatePosition();
        rafId = null;
      });
    };

    const scrollListenerOptions = { passive: true, capture: true } as const;

    window.addEventListener('resize', handleUpdate);
    window.addEventListener('scroll', handleUpdate, scrollListenerOptions);
    
    return () => {
      window.removeEventListener('resize', handleUpdate);
      window.removeEventListener('scroll', handleUpdate, scrollListenerOptions);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [updatePosition]);

  // Scroll target element into view if needed
  useEffect(() => {
    if (!step) return;

    const targetElement = document.querySelector(step.target);
    if (targetElement) {
      targetElement.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
        inline: 'center',
      });
    }
  }, [step]);

  if (!step) {
    return null;
  }

  // Render fallback UI when target element is not found
  if (targetMissing) {
    return createPortal(
      <div className="fixed inset-0 z-9999 flex items-center justify-center bg-black/50">
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-2xl p-6 max-w-sm mx-4">
          {/* Step indicator */}
          <div className="mb-3">
            <span className="text-sm font-medium text-blue-600 dark:text-blue-400">
              Langkah {currentStep + 1} dari {totalSteps}
            </span>
          </div>

          {/* Title */}
          <h3 className="text-lg font-bold mb-2 text-gray-900 dark:text-white">
            {step.title}
          </h3>

          {/* Description */}
          <p className="text-sm text-gray-600 dark:text-gray-300 mb-3 leading-relaxed">
            {step.content}
          </p>

          {/* Warning message */}
          <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-3 mb-4">
            <p className="text-sm text-amber-800 dark:text-amber-400 flex items-start gap-2">
              <span className="text-base">⚠️</span>
              <span>
                Elemen ini tidak tersedia saat ini. Pastikan fitur terkait sudah diaktifkan (contoh: mode Rich Text) atau ada catatan yang tersimpan.
              </span>
            </p>
          </div>

          {/* Navigation buttons */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-2">
              {!isFirstStep && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onPrev}
                  className="min-w-[100px]"
                >
                  Sebelumnya
                </Button>
              )}
            </div>
            
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={onSkip}
                className="text-gray-500 dark:text-gray-400"
              >
                Lewati
              </Button>
              <Button
                size="sm"
                onClick={isLastStep ? onComplete : onNext}
                className="min-w-[120px] bg-blue-600 hover:bg-blue-700 text-white"
              >
                {isLastStep ? 'Selesai' : 'Lewati Langkah Ini'}
              </Button>
            </div>
          </div>

          {/* Progress dots */}
          <div className="flex gap-1.5 mt-4 justify-center">
            {Array.from({ length: totalSteps }).map((_, index) => (
              <div
                key={index}
                className={cn(
                  "w-2 h-2 rounded-full transition-all duration-300",
                  index === currentStep
                    ? "bg-blue-600 dark:bg-blue-400 w-6"
                    : index < currentStep
                    ? "bg-blue-300 dark:bg-blue-600"
                    : "bg-gray-300 dark:bg-gray-600"
                )}
              />
            ))}
          </div>
        </div>
      </div>,
      document.body
    );
  }

  if (!targetPosition || !tooltipPosition) {
    return null;
  }

  return createPortal(
    <div className="fixed inset-0 z-9999">
      {/* Backdrop overlay */}
      <div 
        className="absolute inset-0 bg-black/50 transition-opacity duration-300"
        onClick={onSkip}
      />

      {/* Spotlight cutout */}
      <svg
        className="absolute inset-0 pointer-events-none"
        width="100%"
        height="100%"
      >
        <defs>
          <mask id="spotlight-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            <rect
              x={targetPosition.left}
              y={targetPosition.top}
              width={targetPosition.width}
              height={targetPosition.height}
              rx="8"
              fill="black"
            />
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="black"
          fillOpacity="0.5"
          mask="url(#spotlight-mask)"
        />
      </svg>

      {/* Highlighted element border */}
      <div
        className="absolute border-2 border-blue-500 rounded-lg pointer-events-none animate-pulse"
        style={{
          top: targetPosition.top,
          left: targetPosition.left,
          width: targetPosition.width,
          height: targetPosition.height,
        }}
      />

      {/* Tooltip card */}
      <div
        ref={tooltipRef}
        className={cn(
          "absolute bg-white dark:bg-gray-800 rounded-lg shadow-2xl",
          "border border-gray-200 dark:border-gray-700",
          "max-w-sm w-full p-6",
          "animate-in fade-in slide-in-from-bottom-4 duration-300",
          // Hide tooltip during measurement phase
          !tooltipMeasured && "invisible"
        )}
        style={{
          top: tooltipPosition.top,
          left: tooltipPosition.left,
        }}
      >
        {/* Close button */}
        <button
          onClick={onSkip}
          className="absolute top-3 right-3 p-1 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
          title="Tutup tour"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Step indicator */}
        <div className="mb-3">
          <span className="text-sm font-medium text-blue-600 dark:text-blue-400">
            Langkah {currentStep + 1} dari {totalSteps}
          </span>
        </div>

        {/* Title */}
        <h3 className="text-lg font-bold mb-2 text-gray-900 dark:text-white pr-8">
          {step.title}
        </h3>

        {/* Description */}
        <p className="text-sm text-gray-600 dark:text-gray-300 mb-6 leading-relaxed">
          {step.content}
        </p>

        {/* Navigation buttons */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-2">
            {!isFirstStep && (
              <Button
                variant="outline"
                size="sm"
                onClick={onPrev}
                className="min-w-[100px]"
              >
                Sebelumnya
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={onSkip}
              className="text-gray-500 dark:text-gray-400"
            >
              Lewati
            </Button>
          </div>
          
          <Button
            size="sm"
            onClick={isLastStep ? onComplete : onNext}
            className="min-w-[100px] bg-blue-600 hover:bg-blue-700 text-white"
          >
            {isLastStep ? 'Selesai' : 'Berikutnya'}
          </Button>
        </div>

        {/* Progress dots */}
        <div className="flex gap-1.5 mt-4 justify-center">
          {Array.from({ length: totalSteps }).map((_, index) => (
            <div
              key={index}
              className={cn(
                "w-2 h-2 rounded-full transition-all duration-300",
                index === currentStep
                  ? "bg-blue-600 dark:bg-blue-400 w-6"
                  : index < currentStep
                  ? "bg-blue-300 dark:bg-blue-600"
                  : "bg-gray-300 dark:bg-gray-600"
              )}
            />
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ProductTour;
