'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

interface SecondarySidebarContextType {
  isOpen: boolean;
  toggle: () => void;
}

const SecondarySidebarContext = createContext<SecondarySidebarContextType | undefined>(undefined);

export function SecondarySidebarProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(true);

  // Load state from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem('secondarySidebarOpen');
    if (saved !== null) {
      setIsOpen(saved === 'true');
    }
  }, []);

  // Save state to localStorage when it changes
  useEffect(() => {
    localStorage.setItem('secondarySidebarOpen', String(isOpen));
  }, [isOpen]);

  const toggle = () => {
    setIsOpen(prev => !prev);
  };

  return (
    <SecondarySidebarContext.Provider value={{ isOpen, toggle }}>
      {children}
    </SecondarySidebarContext.Provider>
  );
}

export function useSecondarySidebar() {
  const context = useContext(SecondarySidebarContext);
  if (context === undefined) {
    throw new Error('useSecondarySidebar must be used within a SecondarySidebarProvider');
  }
  return context;
}

