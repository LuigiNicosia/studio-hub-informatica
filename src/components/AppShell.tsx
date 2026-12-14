"use client";

import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import Sidebar from "./Sidebar";
import StudyTimer from "./StudyTimer";
import { Button, ErrorBox } from "./ui";

export default function AppShell({ children }: { children: React.ReactNode }) {
  const loaded = useStore((s) => s.loaded);
  const loadError = useStore((s) => s.loadError);
  const load = useStore((s) => s.load);
  const refreshAIStatus = useStore((s) => s.refreshAIStatus);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => useTheme.getState().init(), []);

  // Ricontrolla periodicamente lo stato del motore AI (es. LM Studio avviato dopo l'app).
  useEffect(() => {
    if (!loaded) return;
    const t = setInterval(() => void refreshAIStatus(), 30_000);
    return () => clearInterval(t);
  }, [loaded, refreshAIStatus]);

  if (loadError) {
    return (
      <div className="flex h-screen items-center justify-center p-8">
        <div className="max-w-md space-y-4">
          <ErrorBox>Impossibile caricare i dati: {loadError}</ErrorBox>
          <Button onClick={() => void load()}>Riprova</Button>
        </div>
      </div>
    );
  }

  if (!loaded) {
    return (
      <div className="flex h-screen items-center justify-center gap-3 text-zinc-400">
        <Loader2 className="h-5 w-5 animate-spin" /> Caricamento…
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden print:block print:h-auto print:overflow-visible">
      <Sidebar />
      <main className="min-w-0 flex-1 overflow-y-auto print:overflow-visible">{children}</main>
      <div className="print:hidden">
        <StudyTimer />
      </div>
    </div>
  );
}
