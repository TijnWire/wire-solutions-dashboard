import type { ReactNode } from "react";
import { Plus, Download, type LucideIcon } from "lucide-react";

// De twee grote knoppen van het systeem (22-12-2026), zoals bij Schouwafspraken:
//  • NieuwKnop — oranje: alles wat iets nieuws begint (nieuwe ronde, afspraak, sanering, voorschouw …)
//  • ExcelKnop — wit met groen: planningen en lijsten downloaden (Excel voor Stedin)
// Eén vorm overal, zodat iedereen meteen ziet wat "nieuw" is en wat "downloaden" is.

type Basis = { titel: ReactNode; sub?: ReactNode; onClick: () => void; disabled?: boolean; icoon?: LucideIcon; className?: string };

export function NieuwKnop({ titel, sub, onClick, disabled, icoon: Icon = Plus, className = "" }: Basis) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className={`group flex min-w-0 items-center gap-2.5 rounded-2xl bg-gradient-to-b from-orange-500 to-orange-600 p-2.5 text-left text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25)] transition hover:brightness-105 active:scale-[.98] disabled:opacity-50 sm:p-3 ${className}`}>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/20"><Icon className="h-5 w-5" /></span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-bold">{titel}</span>
        {sub && <span className="block truncate text-[11px] text-white/75">{sub}</span>}
      </span>
    </button>
  );
}

export function ExcelKnop({ titel, sub, onClick, disabled, icoon: Icon = Download, className = "" }: Basis) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className={`group flex min-w-0 items-center gap-2.5 rounded-2xl border border-emerald-200 bg-white p-2.5 text-left transition hover:border-emerald-400 hover:bg-emerald-50 active:scale-[.98] disabled:opacity-50 sm:p-3 ${className}`}>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white"><Icon className="h-5 w-5" /></span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-bold text-ink-900">{titel}</span>
        {sub && <span className="block truncate text-[11px] text-ink-500">{sub}</span>}
      </span>
    </button>
  );
}
