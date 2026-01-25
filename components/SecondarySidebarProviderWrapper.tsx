'use client';

import { SecondarySidebarProvider } from '@/contexts/SecondarySidebarContext';

export default function SecondarySidebarProviderWrapper({ children }: { children: React.ReactNode }) {
  return <SecondarySidebarProvider>{children}</SecondarySidebarProvider>;
}

