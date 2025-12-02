'use client';

import { createContext, useContext, useEffect, useState, ReactNode } from 'react';

type Theme = 'dark' | 'light';

interface ThemeContextType {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Always use dark theme - no switching allowed
  const [theme] = useState<Theme>('dark');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // Force dark mode - clear any saved light theme
    localStorage.removeItem('theme');
    
    // Always set dark class on HTML element
    const root = document.documentElement;
    root.classList.add('dark');
    
    setMounted(true);
  }, []);

  // Ensure dark class is always applied
  useEffect(() => {
    if (!mounted) return;
    const root = document.documentElement;
    root.classList.add('dark');
    root.classList.remove('light');
  }, [mounted]);

  // Disabled - theme is always dark
  const setTheme = (_newTheme: Theme) => {
    // No-op - theme switching is disabled
  };

  const toggleTheme = () => {
    // No-op - theme switching is disabled
  };

  // Always provide context, even before mounted
  // This prevents the "useTheme must be used within a ThemeProvider" error
  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}

