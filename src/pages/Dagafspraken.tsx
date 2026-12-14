import { useMemo, useState } from "react";
import { CalendarCheck, Check, MapPin, Phone, RotateCcw, User as UserIcon } from "lucide-react";
import { useApp } from "../store/AppContext";
import { Card } from "../components/ui";
import { WeekBalk } from "../components/WeekBalk";
import { toISO } from "../lib/week";
import { toegewezenIds } from "../lib/toewijzing";
import type { Schouwafspraak } from "../lib/types";

// Afspraken per dag (14-12-2026): alle schouw- en bodemafspraken van één dag onder elkaar, per plaats,
// zodat de leiding ze kan nalopen en afvinken. Staat onder WIRE Solutions, in het donkere thema.
const plusDag = (iso: string, n: number) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return toISO(d); };
const dagLang = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" });
type Filter = "alle" | "schouw" | "bodem";

export function Dagafspraken({ ingebed = false }: { ingebed?: boolean } = {}) {
  const { schouwafspraken, users, updateSchouw } = useApp();
  const [dag, setDag] = useState(() => toISO(new Date()));
  const [filter, setFilter] = useState<Filter>("alle");
  const [open, setOpen] = useState(!ingebed);
  const naamVan = (id: string) => users.find((u) => u.id === id)?.naam ?? "";

  const vanDag = useMemo(() => schouwafspraken
    .filter((a) => !a.gearchiveerd && a.datum === dag && a.status !== "Geannuleerd")
    .filter((a) => filter === "alle" || (filter === "bodem" ? a.soort === "bodem" : a.soort !== "bodem"))
    .sort((a, b) => (a.tijd || "99").localeCompare(b.tijd || "99")), [schouwafspraken, dag, filter]);

  const perPlaats = useMemo(() => {
    const m = new Map<string, Schouwafspraak[]>();
    for (const a of vanDag) m.set(a.plaats || "Zonder plaats", [...(m.get(a.plaats || "Zonder plaats") ?? []), a]);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], "nl"));
  }, [vanDag]);

  const klaar = vanDag.filter((a) => a.status === "Uitgevoerd").length;
  const pct = vanDag.length ? Math.round((klaar / vanDag.length) * 100) : 0;
  const vandaag = toISO(new Date());

  return (
    <div className="space-y-5">
      {!ingebed && <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><CalendarCheck className="h-5 w-5" /></span>
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-ink-900">Afspraken</h2>
          <p className="text-sm text-ink-500">Alle afspraken per dag, om na te lopen en af te vinken.</p>
        </div>
      </div>}

      <WeekBalk waarde={dag} label={(dag === vandaag ? "Vandaag · " : "") + new Date(dag + "T12:00:00").toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short" })}
        onVorige={() => setDag(plusDag(dag, -1))} onVolgende={() => setDag(plusDag(dag, 1))} onKies={setDag} />

      {open && <div className="flex flex-wrap gap-2">
        {([["alle", "Alles"], ["schouw", "Schouwafspraken"], ["bodem", "Bodemonderzoeken"]] as [Filter, string][]).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setFilter(k)} className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${filter === k ? "bg-brand-600 text-white" : "bg-white text-ink-600 ring-1 ring-ink-200 hover:bg-ink-50"}`}>{l}</button>
        ))}
      </div>}

      {/* Samenvatting van de dag */}
      <Card className="p-4 sm:p-5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest text-brand-600">Stand van de dag</div>
            <div className="mt-1 text-3xl font-extrabold tabular-nums text-ink-900">{klaar}<span className="text-lg font-bold text-ink-400"> / {vanDag.length}</span></div>
            <div className="text-xs text-ink-500">afspraken nagelopen · {perPlaats.length} {perPlaats.length === 1 ? "plaats" : "plaatsen"}</div>
          </div>
          <div className="text-2xl font-extrabold tabular-nums text-brand-600">{pct}%</div>
        </div>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-ink-100">
          <div className="h-full rounded-full bg-gradient-to-r from-orange-500 to-green-400 transition-all duration-700" style={{ width: `${pct}%` }} />
        </div>
        {ingebed && perPlaats.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {perPlaats.map(([plaats, lijst]) => (
              <span key={plaats} className="rounded-full bg-ink-100 px-2.5 py-1 text-xs font-semibold text-ink-700">{plaats} <span className="tabular-nums opacity-70">{lijst.filter((a) => a.status === "Uitgevoerd").length}/{lijst.length}</span></span>
            ))}
            <button type="button" onClick={() => setOpen((o) => !o)} className="ml-auto rounded-lg px-3 py-1.5 text-xs font-semibold text-brand-600 hover:bg-ink-100">{open ? "Verbergen" : "Afspraken nalopen"}</button>
          </div>
        )}
      </Card>

      {!open ? null : perPlaats.length === 0 ? (
        <Card className="p-10 text-center">
          <CalendarCheck className="mx-auto h-10 w-10 text-ink-300" />
          <p className="mt-3 text-sm text-ink-500">Geen afspraken op {dagLang(dag)}.</p>
        </Card>
      ) : perPlaats.map(([plaats, lijst]) => {
        const af = lijst.filter((a) => a.status === "Uitgevoerd").length;
        return (
          <Card key={plaats} className="overflow-hidden p-0">
            <div className="flex items-center gap-3 border-b border-ink-100 px-4 py-3">
              <MapPin className="h-4 w-4 shrink-0 text-brand-600" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold text-ink-900">{plaats}</div>
                <div className="text-xs text-ink-500">{lijst[0]?.soort === "bodem" ? "Bodemonderzoek" : "Schouwafspraken"}</div>
              </div>
              <span className="rounded-full bg-ink-100 px-2.5 py-1 text-xs font-bold tabular-nums text-ink-700">{af}/{lijst.length}</span>
            </div>
            <div className="divide-y divide-ink-100">
              {lijst.map((a) => {
                const gedaan = a.status === "Uitgevoerd";
                const wie = toegewezenIds(a).map(naamVan).filter(Boolean).join(", ");
                return (
                  <div key={a.id} className={`flex items-start gap-3 px-4 py-3 ${gedaan ? "opacity-60" : ""}`}>
                    <div className="w-12 shrink-0 pt-0.5 text-sm font-bold tabular-nums text-brand-600">{a.tijd ? a.tijd.replace(":", ".") : "—"}</div>
                    <div className="min-w-0 flex-1">
                      <div className={`break-words text-sm font-semibold text-ink-900 ${gedaan ? "line-through" : ""}`}>{a.straat} {a.huisnummer}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-ink-500">
                        {a.contactNaam && <span className="inline-flex items-center gap-1"><UserIcon className="h-3 w-3" />{a.contactNaam}</span>}
                        {a.telefoon && <a href={`tel:${a.telefoon.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1 font-semibold text-brand-600"><Phone className="h-3 w-3" />{a.telefoon}</a>}
                        {wie && <span>{wie}</span>}
                      </div>
                      {a.notitie && <div className="mt-1 text-xs italic text-ink-400">{a.notitie}</div>}
                    </div>
                    <button type="button" onClick={() => updateSchouw(a.id, { status: gedaan ? "Ingepland" : "Uitgevoerd" })}
                      title={gedaan ? "Terugzetten" : "Afvinken als nagelopen"}
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition ${gedaan ? "border-green-500 bg-green-500 text-white" : "border-ink-200 text-ink-400 hover:border-green-400 hover:text-green-600"}`}>
                      {gedaan ? <RotateCcw className="h-4 w-4" /> : <Check className="h-4 w-4" />}
                    </button>
                  </div>
                );
              })}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
