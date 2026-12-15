import { createContext, useContext } from "react";
import { NAV } from "../lib/nav";

// Het icoon van de huidige pagina naast de paginatitel (15-12-2026), zoals bij Veelgestelde vragen.
// App.tsx geeft de actieve menu-sleutel door; het icoon komt uit het menu (lib/nav.ts).
export const PaginaSleutel = createContext<string>("");

export function PaginaIcoon() {
  const key = useContext(PaginaSleutel);
  if (!key || key === "mijnwerk") return null;
  const Icon = NAV.find((n) => n.key === key)?.icon;
  if (!Icon) return null;
  return (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
      <Icon className="h-5 w-5" />
    </span>
  );
}

// Paginakop met icoon, titel en korte uitleg — voor pagina's die nog geen eigen kop hadden.
export function PaginaKop({ titel, sub }: { titel: string; sub?: string }) {
  return (
    <div className="flex items-start gap-3">
      <PaginaIcoon />
      <div className="min-w-0">
        <h2 className="text-xl font-bold text-ink-900">{titel}</h2>
        {sub && <p className="text-sm text-ink-500">{sub}</p>}
      </div>
    </div>
  );
}
