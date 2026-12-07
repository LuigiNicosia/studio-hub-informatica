import type { Metadata } from "next";
import "./globals.css";
import AppShell from "@/components/AppShell";
import { THEME_INIT_SCRIPT } from "@/lib/themeScript";

export const metadata: Metadata = {
  title: "Studio Hub · Informatica",
  description: "Centro personale di studio per l'Informatica con AI locale o cloud",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-theme viene corretto dallo script prima del primo disegno: la differenza col server è voluta
    <html lang="it" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
