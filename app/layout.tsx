import type { Metadata } from "next";
import "./globals.css";
import ThemeProviderWrapper from "@/components/ThemeProviderWrapper";
import SecondarySidebarProviderWrapper from "@/components/SecondarySidebarProviderWrapper";

export const metadata: Metadata = {
  title: "Movie DAM",
  description: "Digital Asset Management for Movies",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="bg-[#0f0f0f] text-white antialiased">
        <ThemeProviderWrapper>
          <SecondarySidebarProviderWrapper>
            {children}
          </SecondarySidebarProviderWrapper>
        </ThemeProviderWrapper>
      </body>
    </html>
  );
}

