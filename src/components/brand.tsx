"use client";
import { useEffect, useState, type ComponentType } from "react";
import { Moon, Sun } from "lucide-react";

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

type Theme = "light" | "dark";
const KEY = "altaos-theme";

/** Script que roda antes da página aparecer, para não piscar o tema errado. */
export const themeBootScript = `try{var t=localStorage.getItem("${KEY}");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;

/** Sol = claro, lua = escuro. Sem escolha salva, começa como o celular. */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme | null>(null);
  useEffect(() => {
    const saved = document.documentElement.getAttribute("data-theme");
    setTheme(saved === "light" || saved === "dark" ? saved : window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  }, []);
  const dark = theme === "dark";
  return (
    <button
      type="button"
      className="theme-toggle"
      aria-label={dark ? "Mudar para o tema claro" : "Mudar para o tema escuro"}
      title={dark ? "Tema claro" : "Tema escuro"}
      onClick={() => {
        const t: Theme = dark ? "light" : "dark";
        setTheme(t);
        document.documentElement.setAttribute("data-theme", t);
        try { localStorage.setItem(KEY, t); } catch {}
      }}
    >
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}

type SheetOption = { label: string; hint: string; icon: ComponentType<{ size?: number }>; run: () => void };

/** Folha "Criar" do botão + (como no Instagram). */
export function CreateSheet({ options, onClose }: { options: SheetOption[]; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <span className="sheet-grip" aria-hidden="true" />
        <h2 id="sheet-title">Criar</h2>
        <div className="sheet-options">
          {options.map((o, i) => (
            <button key={o.label} type="button" autoFocus={i === 0} onClick={() => { onClose(); o.run(); }}>
              <span className="sheet-icon"><o.icon size={20} /></span>
              <span><b>{o.label}</b><small>{o.hint}</small></span>
            </button>
          ))}
        </div>
        <button type="button" className="quiet sheet-cancel" onClick={onClose}>Cancelar</button>
      </div>
    </div>
  );
}
