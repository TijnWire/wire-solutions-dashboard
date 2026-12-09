// Saneren — agenda. Een maandkalender: op elke dag zie je hoeveel adressen er gepland staan; tik een dag
// aan en de geplande adressen van die dag verschijnen eronder (gegroepeerd per sanering/portiek).
// Bronnen: de dossiers (definitieve datum per groep) en de oude opzet (afspraakdatum per adres).
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, MapPin, Phone, CalendarDays } from "lucide-react";
import { useApp } from "../store/AppContext";
import { Card } from "./ui";
import type { Dossier } from "../lib/saneerflow";
import { haalFlowAdressen } from "../lib/saneerflowWerk";

type Gepland = { id: string; datum: string; tijd?: string; straat: string; huisnummer: string; plaats?: string; bewoner?: string; telefoon?: string; groep: string; pd?: string; onOpen?: () => void };

const DAGEN = ["ma", "di", "wo", "do", "vr", "za", "zo"];
const MAANDEN = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const isISO = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}/.test(s);
const dagTitel = (s: string) => new Date(s + "T12:00:00").toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" });

export function SaneerAgenda({ dossiers, onOpenDossier, regio }: { dossiers: Dossier[]; onOpenDossier: (pd: string) => void; regio?: string }) {
  const { saneringen, currentUser } = useApp();
  const [flow, setFlow] = useState<Gepland[] | null>(null);
  const vandaag = iso(new Date());
  const [maand, setMaand] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [gekozen, setGekozen] = useState<string>(vandaag);

  // Adressen van de lopende dossiers ophalen (alleen wat niet is afgeboekt).
  useEffect(() => {
    let weg = false;
    const lopend = dossiers.filter((d) => d.status !== "afgeboekt");
    void Promise.all(lopend.map((d) => haalFlowAdressen(d.pd_nummer).then((r) => ({ d, adressen: r.adressen })))).then((lijsten) => {
      if (weg) return;
      const uit: Gepland[] = [];
      for (const { d, adressen } of lijsten) {
        for (const a of adressen) {
          if (a.verwijderd || !isISO(a.definitieve_datum)) continue;
          uit.push({
            id: a.id, datum: a.definitieve_datum!.slice(0, 10), tijd: d.starttijd || "08:00", straat: a.straat, huisnummer: `${a.huisnummer}${a.toevoeging ?? ""}`,
            plaats: a.plaats, bewoner: a.bewoner, telefoon: a.telefoon, groep: a.cluster_naam || d.gebouw || d.omschrijving || "Sanering", pd: d.pd_nummer,
            onOpen: () => onOpenDossier(d.pd_nummer),
          });
        }
      }
      setFlow(uit);
    });
    return () => { weg = true; };
  }, [dossiers, onOpenDossier]);

  // De oude opzet: afspraakdatum per adres.
  const oud = useMemo<Gepland[]>(() => {
    if (!currentUser) return [];
    const uit: Gepland[] = [];
    for (const s of saneringen) {
      if (s.verwijderd) continue;
      if (regio && (s.regio ?? "").trim().toLowerCase() !== regio.toLowerCase()) continue;
      for (const a of s.adressen) {
        if (!isISO(a.datum)) continue;
        uit.push({ id: `${s.id}-${a.id}`, datum: a.datum.slice(0, 10), tijd: a.tijd, straat: a.straat, huisnummer: a.huisnummer, plaats: a.plaats, bewoner: a.naam, telefoon: a.telefoon, groep: s.naam });
      }
    }
    return uit;
  }, [saneringen, currentUser, regio]);

  const alles = useMemo(() => [...(flow ?? []), ...oud], [flow, oud]);
  const perDag = useMemo(() => {
    const m = new Map<string, Gepland[]>();
    for (const g of alles) m.set(g.datum, [...(m.get(g.datum) ?? []), g]);
    return m;
  }, [alles]);

  // Kalenderraster: maandag t/m zondag, vanaf de maandag vóór de 1e.
  const cellen = useMemo(() => {
    const eerste = new Date(maand);
    const start = new Date(eerste); start.setDate(1 - ((eerste.getDay() + 6) % 7));
    const laatste = new Date(maand.getFullYear(), maand.getMonth() + 1, 0);
    const n = Math.ceil(((laatste.getTime() - start.getTime()) / 864e5 + 1) / 7) * 7;
    return Array.from({ length: n }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  }, [maand]);

  const dagLijst = (perDag.get(gekozen) ?? []).slice().sort((a, b) => `${a.groep}${a.tijd}${a.straat}${a.huisnummer.padStart(5, "0")}`.localeCompare(`${b.groep}${b.tijd}${b.straat}${b.huisnummer.padStart(5, "0")}`, "nl"));
  const groepen = dagLijst.reduce<Map<string, Gepland[]>>((m, g) => m.set(g.groep, [...(m.get(g.groep) ?? []), g]), new Map());
  const naarMaand = (delta: number) => setMaand((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1));

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <button type="button" onClick={() => naarMaand(-1)} aria-label="Vorige maand" className="rounded-lg p-2 text-ink-500 hover:bg-ink-100"><ChevronLeft className="h-5 w-5" /></button>
          <h3 className="flex-1 text-center text-base font-bold capitalize text-ink-900">{MAANDEN[maand.getMonth()]} {maand.getFullYear()}</h3>
          <button type="button" onClick={() => naarMaand(1)} aria-label="Volgende maand" className="rounded-lg p-2 text-ink-500 hover:bg-ink-100"><ChevronRight className="h-5 w-5" /></button>
          <button type="button" onClick={() => { const d = new Date(); setMaand(new Date(d.getFullYear(), d.getMonth(), 1)); setGekozen(vandaag); }} className="ml-1 rounded-lg border border-ink-200 px-3 py-1.5 text-xs font-semibold text-ink-700 hover:bg-ink-50">Vandaag</button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-wide text-ink-400">
          {DAGEN.map((d) => <div key={d} className="pb-1">{d}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {cellen.map((d) => {
            const k = iso(d);
            const inMaand = d.getMonth() === maand.getMonth();
            const n = perDag.get(k)?.length ?? 0;
            const actief = k === gekozen;
            return (
              <button key={k} type="button" onClick={() => setGekozen(k)}
                className={`relative flex aspect-square flex-col items-center justify-center rounded-xl text-sm transition sm:aspect-[4/3] ${
                  actief ? "bg-brand-600 font-bold text-white shadow-md" : n ? "bg-brand-50 font-semibold text-ink-900 hover:bg-brand-100" : "text-ink-600 hover:bg-ink-50"
                } ${inMaand ? "" : "opacity-35"} ${k === vandaag && !actief ? "ring-2 ring-inset ring-brand-400" : ""}`}>
                <span>{d.getDate()}</span>
                {n > 0 && <span className={`mt-0.5 rounded-full px-1.5 text-[10px] font-bold leading-4 ${actief ? "bg-white/25 text-white" : "bg-brand-600 text-white"}`}>{n}</span>}
              </button>
            );
          })}
        </div>
        {flow === null && <div className="mt-3 flex items-center gap-2 text-xs text-ink-400"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Afspraken ophalen…</div>}
      </Card>

      <div>
        <h3 className="mb-2.5 flex items-center gap-2 text-sm font-bold capitalize text-ink-800">
          <CalendarDays className="h-4 w-4 text-brand-600" /> {dagTitel(gekozen)}
          <span className="rounded-full bg-ink-100 px-2 py-0.5 text-xs font-semibold normal-case text-ink-600">{dagLijst.length} {dagLijst.length === 1 ? "adres" : "adressen"}</span>
        </h3>
        {dagLijst.length === 0 ? (
          <Card className="p-6 text-center text-sm text-ink-500">Op deze dag staan geen adressen gepland.</Card>
        ) : (
          <div className="space-y-3">
            {[...groepen.entries()].map(([groep, items]) => (
              <Card key={groep} className="overflow-hidden">
                <button type="button" disabled={!items[0].onOpen} onClick={items[0].onOpen} className="flex w-full items-center gap-2 border-b border-ink-100 bg-ink-50/60 px-4 py-2.5 text-left enabled:hover:bg-ink-100/60">
                  <MapPin className="h-4 w-4 text-brand-600" />
                  <span className="flex-1 truncate text-sm font-bold text-ink-900">{groep}</span>
                  {items[0].tijd && <span className="text-xs font-semibold text-ink-500">vanaf {items[0].tijd}</span>}
                  {items[0].onOpen && <ChevronRight className="h-4 w-4 text-ink-300" />}
                </button>
                <div className="divide-y divide-ink-100">
                  {items.map((g) => (
                    <div key={g.id} className="flex items-center gap-3 px-4 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-ink-900">{g.straat} {g.huisnummer}{g.plaats ? <span className="font-normal text-ink-500"> · {g.plaats}</span> : null}</div>
                        {g.bewoner && <div className="truncate text-xs text-ink-500">{g.bewoner}</div>}
                      </div>
                      {g.telefoon && <a href={`tel:${g.telefoon}`} className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 px-2.5 py-1.5 text-xs font-semibold text-ink-700 hover:bg-ink-50"><Phone className="h-3.5 w-3.5" /> Bel</a>}
                    </div>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
