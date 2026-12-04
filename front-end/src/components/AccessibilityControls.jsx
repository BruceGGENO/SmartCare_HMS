import React from 'react';
import { Moon, Sun, Type } from 'lucide-react';
import { useAccessibility } from '../contexts/AccessibilityContext';

export default function AccessibilityControls() {
  const { toggleDarkMode, cycleFontScale, fontScale, fontScaleLabel } =
    useAccessibility();

  const isDark =
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('dark');

  return (
    <div className="flex items-center gap-1.5" role="group" aria-label="Accessibility controls">
      <button
        type="button"
        onClick={cycleFontScale}
        title={`Text size: ${fontScaleLabel} (click to change)`}
        aria-label={`Change text size, current: ${fontScaleLabel}`}
        className="flex items-center gap-1 px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 text-xs font-bold transition"
      >
        <Type className="w-3.5 h-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">
          {fontScale === 'normal' ? 'A' : fontScale === 'large' ? 'A+' : 'A++'}
        </span>
      </button>

      <button
        type="button"
        onClick={toggleDarkMode}
        title="Toggle dark mode"
        aria-label="Toggle dark mode"
        aria-pressed={isDark}
        className="p-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 transition"
      >
        {isDark ? (
          <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
        ) : (
          <Moon className="w-4 h-4 text-slate-600" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
