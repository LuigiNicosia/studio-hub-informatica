export const THEME_KEY = "studio-hub:theme";

export const THEME_INIT_SCRIPT = `(function(){try{var c=localStorage.getItem("${THEME_KEY}")||"dark";var r=c==="system"?(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"):c;document.documentElement.dataset.theme=r==="light"?"light":"dark";}catch(e){document.documentElement.dataset.theme="dark";}})();`;
