import { ChevronLeft, ChevronRight } from "lucide-react";
import { DatumKiezer } from "./DatumKiezer";

// Eén nette weekbalk voor alle projecten: ‹ [ groot vlak met week + datums + kalender ] ›
// Alle drie even hoog, het middenvlak vult de volle breedte. Klik op het midden → datumkiezer.
export function WeekBalk({ waarde, label, sub, onVorige, onVolgende, onKies }: {
  waarde: string;               // ISO-datum voor de datumkiezer
  label: string;                // bv. "Week 51"
  sub?: string;                 // bv. "14–18 dec 2026"
  onVorige: () => void;
  onVolgende: () => void;
  onKies: (iso: string) => void;
}) {
  const pijl = "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-ink-200 bg-white text-ink-600 shadow-sm transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700";
  return (
    // In het WIRE-thema (22-12-2026): donker vak met oranje accent, overal waar door de weken wordt gebladerd.
    <div className="wire-donker flex w-full items-center gap-2 rounded-2xl border p-1.5">
      <button type="button" onClick={onVorige} className={pijl} aria-label="Vorige"><ChevronLeft className="h-5 w-5" /></button>
      <div className="min-w-0 flex-1">
        <DatumKiezer
          value={waarde}
          onChange={(iso) => iso && onKies(iso)}
          weergave={sub ? `${label} · ${sub}` : label}
          triggerClassName="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-ink-200 bg-white px-3 text-center text-[15px] font-bold text-ink-900 shadow-sm outline-none transition hover:border-brand-300 hover:bg-brand-50/40 focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
        />
      </div>
      <button type="button" onClick={onVolgende} className={pijl} aria-label="Volgende"><ChevronRight className="h-5 w-5" /></button>
    </div>
  );
}
