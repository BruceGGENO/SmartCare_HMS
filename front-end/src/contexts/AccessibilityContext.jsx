import React, { createContext, useContext, useEffect, useState } from 'react';

const THEME_KEY = 'smartcare_theme';
const FONT_SCALE_KEY = 'smartcare_font_scale';

const FONT_SCALES = Object.freeze({
  normal: { label: 'Normal', percent: '100%' },
  large: { label: 'Large', percent: '112.5%' },
  xlarge: { label: 'Extra Large', percent: '125%' },
});

const AccessibilityContext = createContext(null);

export function AccessibilityProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'light' || saved === 'dark' || saved === 'system'
      ? saved
      : 'system';
  });

  const [fontScale, setFontScale] = useState(() => {
    const saved = localStorage.getItem(FONT_SCALE_KEY);
    return saved && FONT_SCALES[saved] ? saved : 'normal';
  });

  useEffect(() => {
    localStorage.setItem(THEME_KEY, theme);
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const isDark =
        theme === 'dark' || (theme === 'system' && media.matches);
      document.documentElement.classList.toggle('dark', isDark);
      document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    };

    applyTheme();
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(FONT_SCALE_KEY, fontScale);
    document.documentElement.style.fontSize =
      FONT_SCALES[fontScale]?.percent || '100%';
  }, [fontScale]);

  const toggleDarkMode = () => {
    const currentlyDark = document.documentElement.classList.contains('dark');
    setTheme(currentlyDark ? 'light' : 'dark');
  };

  const cycleFontScale = () => {
    setFontScale(prev =>
      prev === 'normal' ? 'large' : prev === 'large' ? 'xlarge' : 'normal'
    );
  };

  return (
    <AccessibilityContext.Provider
      value={{
        theme,
        setTheme,
        toggleDarkMode,
        fontScale,
        setFontScale,
        cycleFontScale,
        fontScaleLabel: FONT_SCALES[fontScale]?.label || 'Normal',
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) {
    throw new Error('useAccessibility must be used within AccessibilityProvider.');
  }
  return ctx;
}
