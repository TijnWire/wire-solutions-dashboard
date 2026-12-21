import { Mail, Minus, Plus } from "lucide-react";
import type { Brievenronde } from "../lib/types";
import { useApp } from "../store/AppContext";

// Blanco brieven (22-12-2026): geen schatting meer. De medewerker vult per straat in hoeveel blanco's
// hij echt heeft gegooid (voor woningen die niet op de lijst staan). Het totaal staat bovenaan en
// telt mee in de bevestiging aan de opdrachtgever.
export const blancoTotaal = (rondes: Brievenronde[]) => rondes.reduce((t, r) => t + (r.blancoGegooid ?? 0), 0);

export function BlancoBerekening({ rondes }: { rondes: Brievenronde[] }) {
  const { updateRonde, currentUser } = useApp();
  const straten = [...rondes].filter((r) => r.straat).sort((a, b) => a.straat.localeCompare(b.straat, "nl"));
  const totaal = blancoTotaal(rondes);
  const zet = (r: Brievenronde, n: number) => updateRonde(r.id, { blancoGegooid: Math.max(0, Math.round(n)) || undefined, blancoDoor: currentUser?.id });

  return (
    <div className="overflow-hidden rounded-2xl border border-amber-200 bg-amber-50/40">
      <div className="flex items-center gap-3 border-b border-amber-100 px-4 py-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white"><Mail className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold leading-tight text-ink-900">Blanco's gegooid</div>
          <div className="text-xs leading-snug text-ink-500">Vul per straat in hoeveel blanco brieven je hebt gegooid.</div>
        </div>
        <div className="shrink-0 text-right leading-none">
          <div className="text-3xl font-extrabold tabular-nums text-amber-600">{totaal}</div>
          <div className="mt-1 text-[10px] font-bold uppercase tracking-wider text-ink-400">totaal</div>
        </div>
      </div>
      <div className="divide-y divide-amber-100">
        {straten.map((r) => {
          const n = r.blancoGegooid ?? 0;
          return (
            <div key={r.id} className="flex items-center gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-ink-900">{r.straat}</div>
                <div className="text-xs text-ink-500">{r.adressen.filter((a) => !a.ontbreekt).length} op de lijst</div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button type="button" onClick={() => zet(r, n - 1)} disabled={n === 0} aria-label={`Eén blanco minder bij ${r.straat}`}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-ink-200 bg-white text-ink-600 hover:bg-ink-50 disabled:opacity-40"><Minus className="h-4 w-4" /></button>
                <input type="number" inputMode="numeric" min={0} value={n || ""} placeholder="0"
                  onChange={(e) => zet(r, Number(e.target.value) || 0)} aria-label={`Blanco's gegooid in ${r.straat}`}
                  className="h-9 w-14 rounded-lg border border-ink-200 bg-white text-center text-sm font-bold tabular-nums outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100" />
                <button type="button" onClick={() => zet(r, n + 1)} aria-label={`Eén blanco meer bij ${r.straat}`}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500 text-white hover:bg-amber-600"><Plus className="h-4 w-4" /></button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
