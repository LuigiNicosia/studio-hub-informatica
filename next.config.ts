import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pdf.js (unpdf), il canvas nativo e tesseract.js (che avvia worker con file propri)
  // vanno caricati da node_modules così come sono, fuori dal bundle server
  serverExternalPackages: ["unpdf", "@napi-rs/canvas", "tesseract.js"],
  // Nasconde il pulsante "N" degli strumenti di sviluppo di Next.js
  // (gli errori di compilazione/esecuzione vengono comunque mostrati)
  devIndicators: false,
};

export default nextConfig;
