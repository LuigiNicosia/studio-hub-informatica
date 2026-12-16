import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pdf.js (unpdf), il canvas nativo e tesseract.js (che avvia worker con file propri)
  // vanno caricati da node_modules così come sono, fuori dal bundle server
  serverExternalPackages: ["unpdf", "@napi-rs/canvas", "tesseract.js"],
  // Nasconde il pulsante "N" degli strumenti di sviluppo di Next.js
  // (gli errori di compilazione/esecuzione vengono comunque mostrati)
  devIndicators: false,
  experimental: {
    // Con proxy.ts Next tiene in memoria il corpo delle richieste e, oltre questo limite, lo tronca
    // senza errore (default 10 MB). Deve superare il massimo accettato da /api/extract (requestGuard.ts).
    proxyClientMaxBodySize: "210mb",
  },
};

export default nextConfig;
