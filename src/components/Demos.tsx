import { useState } from "react";
import type { Lang } from "../i18n";

// Tres demos animadas (CSS puro, en bucle) diseñadas en la herramienta Diseño.
const LABELS = {
  es: { found: "Cien años de soledad", author: "G. García Márquez", want: "quiero leer", read: "leído", when: "Mar 2026", books: "libros leídos en 2026" },
  en: { found: "One Hundred Years of Solitude", author: "G. García Márquez", want: "want to read", read: "read", when: "Mar 2026", books: "books read in 2026" },
};

function Cover({ hue, className = "" }: { hue: number; className?: string }) {
  return (
    <span className={`dm-cover ${className}`} style={{ ["--h" as string]: hue }}>
      <i />
      <i />
    </span>
  );
}

function ScanDemo({ lang }: { lang: Lang }) {
  const l = LABELS[lang];
  return (
    <div className="dm dm-scan" aria-hidden="true">
      <div className="dm-scan-book">
        <Cover hue={150} />
        <span className="dm-barcode" />
        <span className="dm-beam" />
      </div>
      <div className="dm-found">
        <Cover hue={150} className="dm-mini" />
        <div>
          <b>{l.found}</b>
          <small>{l.author}</small>
        </div>
        <span className="dm-check">✓</span>
      </div>
    </div>
  );
}

function OrganizeDemo({ lang }: { lang: Lang }) {
  const l = LABELS[lang];
  return (
    <div className="dm dm-org" aria-hidden="true">
      <div className="dm-card">
        <Cover hue={20} />
        <div className="dm-card-body">
          <b>{l.found}</b>
          <small>{l.author}</small>
          <span className="dm-badges">
            <span className="dm-pill dm-pill-want">♥ {l.want}</span>
            <span className="dm-pill dm-pill-read">{l.read}</span>
          </span>
          <span className="dm-date">{l.when}</span>
        </div>
      </div>
    </div>
  );
}

function YearDemo({ lang }: { lang: Lang }) {
  const l = LABELS[lang];
  const hues = [150, 20, 210, 45, 330, 180, 95, 260];
  return (
    <div className="dm dm-year" aria-hidden="true">
      <div className="dm-count">
        <span className="dm-num" />
        <small>{l.books}</small>
      </div>
      <div className="dm-shelf">
        {hues.map((h, i) => (
          <Cover key={h} hue={h} className="dm-pop" />
        ))}
      </div>
    </div>
  );
}

interface Props {
  lang: Lang;
  items: { heading: string; text: string }[];
}

export function Demos({ lang, items }: Props) {
  // En móvil se ve un video a la vez; en escritorio se ven los tres.
  const [open, setOpen] = useState(0);
  const demos = [ScanDemo, OrganizeDemo, YearDemo];

  return (
    <ul className="points">
      {items.map((p, i) => {
        const Demo = demos[i];
        const isOpen = open === i;
        return (
          <li key={p.heading} className={isOpen ? "open" : ""}>
            <button
              className="point-head"
              aria-expanded={isOpen}
              aria-controls={`demo-${i}`}
              onClick={() => setOpen(isOpen ? -1 : i)}
            >
              <strong>{p.heading}</strong>
              <span className="chev" aria-hidden="true" />
            </button>
            <div className="point-panel" id={`demo-${i}`} role="group" aria-label={p.text}>
              <Demo lang={lang} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
