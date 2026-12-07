// Senza "use client": la stringa serve al layout (Server Component).

export const THEME_KEY = "studio-hub:theme";

/** Imposta data-theme su <html> prima del primo disegno (niente lampo del tema sbagliato). */
export const THEME_INIT_SCRIPT = `(function(){try{var c=localStorage.getItem("${THEME_KEY}")||"dark";var r=c==="system"?(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"):c;document.documentElement.dataset.theme=r==="light"?"light":"dark";}catch(e){document.documentElement.dataset.theme="dark";}})();`;
