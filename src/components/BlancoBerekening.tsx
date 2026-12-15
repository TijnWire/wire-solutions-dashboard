import { useMemo, useState } from "react";
import { Calculator, Printer } from "lucide-react";
import type { Brievenronde } from "../lib/types";

// Extra blanco brieven (16-12-2026): hoeveel blanco's moeten er extra mee voor adressen die niet op de lijst staan?
// Per straat kijken we naar de nummerreeks op de lijst (even en oneven apart): elk nummer dat binnen de
// reeks ontbreekt kan een woning zijn zonder brief. Daarbij de adressen die als "ontbreekt" zijn gemarkeerd,
// en een marge voor toevoegingen (A, B, 1-hoog …) die niet op de lijst staan.
const MARGES = [0, 5, 10, 15, 20];

function gatenInReeks(nummers: number[]): number[] {
  const uit: number[] = [];
  for (const pariteit of [0, 1]) {
    const reeks = [...new Set(nummers.filter((n) => n % 2 === pariteit))].sort((a, b) => a - b);
    for (let i = 1; i < reeks.length; i++) for (let n = reeks[i - 1] + 2; n < reeks[i]; n += 2) uit.push(n);
  }
  return uit.sort((a, b) => a - b);
}

export function BlancoBerekening({ rondes }: { rondes: Brievenronde[] }) {
  const [marge, setMarge] = useState(10);
  const perStraat = useMemo(() => rondes.map((r) => {
    const op = r.adressen.filter((a) => !a.ontbreekt);
    const gaten = gatenInReeks(op.map((a) => a.huisnummer).filter((n) => Number.isFinite(n) && n > 0));
    const ontbreekt = r.adressen.filter((a) => a.ontbreekt).length;
    return { id: r.id, straat: r.straat, plaats: r.plaats, opLijst: op.length, gaten, ontbreekt };
  }).sort((a, b) => a.straat.localeCompare(b.straat, "nl")), [rondes]);

  const opLijst = perStraat.reduce((t, s) => t + s.opLijst, 0);
  const basis = perStraat.reduce((t, s) => t + s.gaten.length + s.ontbreekt, 0);
  const extraMarge = Math.ceil((opLijst * marge) / 100);
  const totaal = basis + extraMarge;

  return (
    <div className="overflow-hidden rounded-2xl border border-amber-200 bg-amber-50/40">
      <div className="flex flex-wrap items-center gap-3 border-b border-amber-100 px-4 py-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white"><Calculator className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-ink-900">Extra blanco brieven</div>
          <div className="text-xs text-ink-500">Voor adressen die niet op de lijst staan</div>
        </div>
        <div className="text-right">
          <div className="inline-flex items-center gap-1.5 text-3xl font-extrabold tabular-nums text-amber-600"><Printer className="h-5 w-5" />{totaal}</div>
          <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">extra printen</div>
        </div>
      </div>
      <div className="space-y-3 p-4">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-white p-2.5 ring-1 ring-ink-100"><div className="text-lg font-bold tabular-nums text-ink-900">{opLijst}</div><div className="text-[11px] text-ink-500">op de lijst</div></div>
          <div className="rounded-xl bg-white p-2.5 ring-1 ring-ink-100"><div className="text-lg font-bold tabular-nums text-ink-900">{basis}</div><div className="text-[11px] text-ink-500">gaten in de reeks</div></div>
          <div className="rounded-xl bg-white p-2.5 ring-1 ring-ink-100"><div className="text-lg font-bold tabular-nums text-ink-900">{extraMarge}</div><div className="text-[11px] text-ink-500">marge {marge}%</div></div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-ink-600">Marge voor toevoegingen (A, B, 1-hoog):</span>
          {MARGES.map((m) => (
            <button key={m} type="button" onClick={() => setMarge(m)} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${marge === m ? "bg-amber-500 text-white" : "bg-white text-ink-600 ring-1 ring-ink-200 hover:bg-ink-50"}`}>{m}%</button>
          ))}
        </div>
        <div className="divide-y divide-amber-100 overflow-hidden rounded-xl bg-white ring-1 ring-ink-100">
          {perStraat.map((s) => {
            const extra = s.gaten.length + s.ontbreekt;
            return (
              <div key={s.id} className="flex items-start gap-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-ink-800">{s.straat}</div>
                  <div className="text-xs text-ink-500">
                    {s.opLijst} op de lijst{s.ontbreekt ? ` · ${s.ontbreekt} ontbreekt` : ""}
                    {s.gaten.length > 0 && <> · mist nr. {s.gaten.slice(0, 12).join(", ")}{s.gaten.length > 12 ? " …" : ""}</>}
                  </div>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${extra ? "bg-amber-100 text-amber-700" : "bg-ink-100 text-ink-400"}`}>+{extra}</span>
              </div>
            );
          })}
        </div>
        <p className="text-[11px] text-ink-400">Ontbrekende nummers tellen per kant van de straat (even en oneven apart). De marge is een schatting voor woningen met een toevoeging die niet op de lijst staan.</p>
      </div>
    </div>
  );
}
