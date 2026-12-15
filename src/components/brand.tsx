"use client";
import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

/** Marca Alta OS: a mira da câmera (cantos de foco) com o A da Alta Captura e o ponto de gravação. */
export function AltaMark({ size = 32, title = "Alta OS" }: { size?: number; title?: string }) {
  return (
    <svg className="alta-mark" width={size} height={size} viewBox="0 0 32 32" role="img" aria-label={title}>
      <g fill="none" stroke="var(--gold)" strokeWidth="1.6" strokeLinecap="round">
        <path d="M3 9V4.5C3 3.7 3.7 3 4.5 3H9" />
        <path d="M23 3h4.5c.8 0 1.5.7 1.5 1.5V9" />
        <path d="M29 23v4.5c0 .8-.7 1.5-1.5 1.5H23" />
        <path d="M9 29H4.5C3.7 29 3 28.3 3 27.5V23" />
      </g>
      <path d="M10.2 23.5 16 8.5l5.8 15M12.6 18.2h6.8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24.2" cy="8.4" r="1.7" fill="var(--gold)" />
    </svg>
  );
}

export function Wordmark({ sub }: { sub?: string }) {
  return (
    <span className="wordmark">
      <AltaMark size={30} />
      <span className="wordmark-text">
        <b>Alta</b>
        <em>OS</em>
        {sub ? <small>{sub}</small> : null}
      </span>
    </span>
  );
}

/** Cantos da mira em volta de qualquer bloco (decorativo). */
export function Viewfinder() {
  return (
    <span className="viewfinder" aria-hidden="true">
      <i /><i /><i /><i />
    </span>
  );
}

type Theme = "auto" | "light" | "dark";
const KEY = "altaos-theme";

export function applyTheme(t: Theme) {
  const root = document.documentElement;
  if (t === "auto") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", t);
}

/** Script que roda antes da página aparecer, para não piscar o tema errado. */
export const themeBootScript = `try{var t=localStorage.getItem("${KEY}");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("auto");
  useEffect(() => {
    try {
      const t = localStorage.getItem(KEY);
      if (t === "light" || t === "dark") setTheme(t);
    } catch {}
  }, []);
  const next: Record<Theme, Theme> = { auto: "light", light: "dark", dark: "auto" };
  const label: Record<Theme, string> = { auto: "Tema: segue o celular", light: "Tema: claro", dark: "Tema: escuro" };
  const Icon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  return (
    <button
      type="button"
      className="theme-toggle"
      aria-label={label[theme] + ". Tocar para trocar"}
      title={label[theme]}
      onClick={() => {
        const t = next[theme];
        setTheme(t);
        applyTheme(t);
        try {
          if (t === "auto") localStorage.removeItem(KEY);
          else localStorage.setItem(KEY, t);
        } catch {}
      }}
    >
      <Icon size={17} />
    </button>
  );
}
