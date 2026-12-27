export type Theme = "light" | "dark";

export const THEME_KEY = "ss:theme";

/**
 * Runs before the first paint: the saved theme, or the device's setting (and the chosen language for <html lang>).
 * Keeps pages from flashing white in dark mode (see the "preventing flash" guide).
 */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";var h=document.documentElement;h.dataset.theme=t;var l=document.cookie.match(/(?:^|; )ss_lang=(bn|en)(?:;|$)/);if(l)h.lang=l[1]}catch(e){}})()`;
