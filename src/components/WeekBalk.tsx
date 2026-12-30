import { ChevronLeft, ChevronRight } from "lucide-react";
import { DatumKiezer } from "./DatumKiezer";

// Eén nette weekbalk voor alle projecten: ‹ [ groot vlak met week + datums + kalender ] ›
// Het middenvlak heeft altijd de oranje rand (30-12-2026). Alle drie even hoog, het middenvlak vult de volle breedte. Klik op het midden → datumkiezer.
export function WeekBalk({ waarde, label, sub, onVorige, onVolgende, onKies, donker }: {
  waarde: string;               // ISO-datum voor de datumkiezer
  label: string;                // bv. "Week 51"
  sub?: string;                 // bv. "14–18 dec 2026"
  onVorige: () => void;
  onVolgende: () => void;
  onKies: (iso: string) => void;
  donker?: boolean;             // op een donker paneel (Projectbeheer, Mijn werk)
}) {
  const pijl = donker
    ? "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[.06] text-white/80 transition hover:border-orange-300/60 hover:bg-white/10"
    : "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-ink-200 bg-white text-ink-600 shadow-sm transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700";
  return (
    <div className="flex w-full items-center gap-2">
      <button type="button" onClick={onVorige} className={pijl} aria-label="Vorige"><ChevronLeft className="h-5 w-5" /></button>
      <div className="min-w-0 flex-1">
        <DatumKiezer
          value={waarde}
          onChange={(iso) => iso && onKies(iso)}
          weergave={sub ? `${label} · ${sub}` : label}
          triggerClassName={donker
            ? "flex h-12 w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-orange-300/70 bg-white/[.07] px-3 text-center text-[15px] font-bold text-white outline-none transition hover:bg-white/10 focus:ring-2 focus:ring-orange-300/30"
            : "flex h-12 w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-brand-300 bg-stone-100/70 px-3 text-center text-[15px] font-bold text-ink-900 shadow-sm outline-none transition hover:border-brand-400 hover:bg-brand-50/50 focus:border-brand-500 focus:ring-2 focus:ring-brand-100"}
        />
      </div>
      <button type="button" onClick={onVolgende} className={pijl} aria-label="Volgende"><ChevronRight className="h-5 w-5" /></button>
    </div>
  );
}
