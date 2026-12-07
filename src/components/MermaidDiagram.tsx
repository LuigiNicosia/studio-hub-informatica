"use client";

import { useEffect, useId, useState } from "react";
import { Loader2 } from "lucide-react";

let initialized = false;

async function getMermaid() {
  const mermaid = (await import("mermaid")).default;
  if (!initialized) {
    mermaid.initialize({
      startOnLoad: false,
      theme: "dark",
      securityLevel: "strict",
      fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
      flowchart: { htmlLabels: true, curve: "basis" },
      themeVariables: {
        primaryColor: "#312e81",
        primaryTextColor: "#e0e7ff",
        primaryBorderColor: "#6366f1",
        lineColor: "#a1a1aa",
        secondaryColor: "#164e63",
        tertiaryColor: "#18181b",
        background: "#09090b",
      },
    });
    initialized = true;
  }
  return mermaid;
}

/** Valida una sorgente Mermaid; restituisce il messaggio d'errore o null. */
export async function validateMermaid(code: string): Promise<string | null> {
  try {
    const mermaid = await getMermaid();
    await mermaid.parse(code);
    return null;
  } catch (err) {
    return (err as Error).message ?? String(err);
  }
}

export default function MermaidDiagram({ code, onError }: { code: string; onError?: (message: string | null) => void }) {
  const rawId = useId();
  const id = "mmd" + rawId.replace(/[^a-zA-Z0-9]/g, "");
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setSvg(null);
    setError(null);
    (async () => {
      try {
        const mermaid = await getMermaid();
        await mermaid.parse(code);
        const { svg } = await mermaid.render(id, code);
        if (!cancelled) {
          setSvg(svg);
          onError?.(null);
        }
      } catch (err) {
        // mermaid può lasciare nel DOM un elemento d'errore temporaneo
        document.getElementById("d" + id)?.remove();
        document.getElementById(id)?.remove();
        const msg = ((err as Error).message ?? String(err)).split("\n").slice(0, 4).join("\n");
        if (!cancelled) {
          setError(msg);
          onError?.(msg);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, id]);

  if (error) {
    return (
      <div className="rounded-lg border border-red-900/60 bg-red-950/30 p-3 text-xs">
        <div className="font-medium text-red-300">Il diagramma non è valido</div>
        <pre className="mt-1 whitespace-pre-wrap text-red-300/80">{error}</pre>
        <details className="mt-2 text-zinc-400">
          <summary className="cursor-pointer">Sorgente</summary>
          <pre className="mt-1 whitespace-pre-wrap">{code}</pre>
        </details>
      </div>
    );
  }
  if (!svg) {
    return (
      <div className="flex h-32 items-center justify-center text-zinc-500">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }
  return <div className="mermaid-host overflow-x-auto py-2" dangerouslySetInnerHTML={{ __html: svg }} />;
}
