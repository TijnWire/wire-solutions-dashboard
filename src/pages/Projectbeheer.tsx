import { pdTekst } from "../lib/pd";
import { useMemo, useState } from "react";
import { Briefcase, Users, Receipt, AlertTriangle, Search, X, CalendarClock, CalendarCheck, ChevronLeft, ChevronRight } from "lucide-react";
import { lopendWerk, type WerkItem, type WerkSoort, type WeekKeuze } from "../lib/werkOverzicht";
import { weekStartISO, weekEindISO, verschuifWeek, weekNummer, weekBereik, toISO } from "../lib/week";
import { useApp } from "../store/AppContext";
import { useNav } from "../store/NavContext";
import { Card, Badge } from "../components/ui";
import { Teller } from "../components/Teller";
import { Dagafspraken } from "./Dagafspraken";

const veld = "w-full rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100";

// Boekhouding-overzicht van alle lopende projecten: bezetting, uurtarief, PD-nummer en gekoppelde facturen.
export function Projectbeheer() {
  const { users, rondes, schouwMappen, schouwafspraken, buurtaanpak, gasProjecten, gasAdressen, saneringen, tauwOpdrachten } = useApp();
  const [soortFilter, setSoortFilter] = useState<"" | WerkSoort>("");
  // Weekkeuze: "alle weken" of één week (maandag-ISO). Bij schouwafspraken tellen de afspraken van de week erna mee.
  const [weekMa, setWeekMa] = useState<string | null>(null);
  const deWeek: WeekKeuze | undefined = weekMa ? { van: weekMa, tot: weekEindISO(weekMa), nr: weekNummer(weekMa) } : undefined;
  const werkAlles = useMemo(() => lopendWerk({ rondes, schouwMappen, schouwafspraken, buurtaanpak, gasProjecten, gasAdressen, saneringen, tauwOpdrachten }, deWeek),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rondes, schouwMappen, schouwafspraken, buurtaanpak, gasProjecten, gasAdressen, saneringen, tauwOpdrachten, weekMa]);
  // In een gekozen week alleen het werk waar die week iets gebeurt.
  const werk = deWeek ? werkAlles.filter((w) => (w.week?.n ?? 0) > 0) : werkAlles;
  const { navigeer } = useNav();
  const [zoek, setZoek] = useState("");
  const [tab, setTab] = useState<"vandaag" | "projecten">(() => { try { return localStorage.getItem("wire.pbTab") === "vandaag" ? "vandaag" : "projecten"; } catch { return "projecten"; } });
  const kiesTab = (t: "vandaag" | "projecten") => { setTab(t); try { localStorage.setItem("wire.pbTab", t); } catch { /* */ } };
  const afsprakenVandaag = schouwafspraken.filter((a) => !a.gearchiveerd && a.status !== "Geannuleerd" && a.datum === toISO(new Date())).length;
  const naamVanUser = (id: string) => users.find((u) => u.id === id)?.naam ?? "Onbekend";

  const q = zoek.trim().toLowerCase();
  const alleMensen = new Set<string>();
  werk.forEach((w) => w.mensen.forEach((id) => alleMensen.add(id)));
  const bijBoekhouding = werk.filter((w) => w.bijBoekhouding).length;
  const dag = new Date().toISOString().slice(0, 10);
  const over7 = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  const deadlineTeLaat = werk.filter((w) => w.deadline && w.deadline < dag && !w.bijBoekhouding).length;
  const deadlineBinnenkort = werk.filter((w) => w.deadline && w.deadline >= dag && w.deadline <= over7 && !w.bijBoekhouding).length;
  const soorten = [...new Set(werk.map((w) => w.soort))];
  const werkGefilterd = werk
    .filter((w) => !soortFilter || w.soort === soortFilter)
    .filter((w) => !q || `${w.naam} ${w.sub ?? ""} ${w.pd ?? ""} ${w.soort} ${w.mensen.map(naamVanUser).join(" ")}`.toLowerCase().includes(q))
    .sort((a, b) => (a.bijBoekhouding ? 1 : 0) - (b.bijBoekhouding ? 1 : 0) || (a.deadline || "9999").localeCompare(b.deadline || "9999") || a.naam.localeCompare(b.naam, "nl"));

  // Werk in twee banen: wat loopt, en wat klaar is of bij de boekhouding ligt (bijv. brieven 164/164 bezorgd).
  const afgerond = (w: WerkItem) => w.bijBoekhouding || (w.totaal > 0 && w.klaar >= w.totaal) || w.status === "Klaar" || w.status === "Afgerond";
  const banen: { key: string; titel: string; uitleg: string; stip: string; lijst: WerkItem[] }[] = [
    { key: "loopt", titel: "Loopt", uitleg: "in uitvoering", stip: "bg-brand-500", lijst: werkGefilterd.filter((w) => !afgerond(w)) },
    { key: "klaar", titel: "Klaar & boekhouding", uitleg: "afgerond of klaar om te factureren", stip: "bg-green-500", lijst: werkGefilterd.filter(afgerond) },
  ];
  const perSoort = soorten.map((s) => ({ s, n: werk.filter((w) => w.soort === s).length })).sort((a, b) => b.n - a.n);
  const initialen = (id: string) => naamVanUser(id).split(" ").filter(Boolean).map((d) => d[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Kop met kerncijfers, verdeling per soort werk en de mensen die erop zitten */}
      <section className="mw-paneel op-in relative isolate overflow-hidden rounded-3xl border border-white/10 p-5 text-white sm:p-7">
        <div className="mw-gloed pointer-events-none absolute -left-16 -top-24 -z-10 h-72 w-72 rounded-full bg-[radial-gradient(closest-side,rgba(240,138,36,0.38),transparent)]" />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Projectbeheer</h2>
            <p className="mt-1 text-sm text-white/65">Al het lopende werk op één plek inzichtelijk</p>
          </div>
          {alleMensen.size > 0 && (
            <div className="flex items-center">
              {[...alleMensen].slice(0, 7).map((id, i) => (
                <span key={id} title={naamVanUser(id)} style={{ zIndex: 10 - i }} className="-ml-2 flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#2a1505] bg-gradient-to-br from-orange-400 to-orange-700 text-[11px] font-bold first:ml-0">{initialen(id)}</span>
              ))}
              {alleMensen.size > 7 && <span className="-ml-2 flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#2a1505] bg-white/15 text-[11px] font-bold">+{alleMensen.size - 7}</span>}
            </div>
          )}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-white/10 sm:grid-cols-4">
          {[
            { icon: Briefcase, label: "Lopend werk", n: werk.length, sub: `${soorten.length} onderdelen` },
            { icon: Users, label: "Mensen ingezet", n: alleMensen.size, sub: "op dit werk" },
            { icon: Receipt, label: "Bij boekhouding", n: bijBoekhouding, sub: "klaar om te factureren" },
            { icon: AlertTriangle, label: "Deadlines", n: deadlineTeLaat + deadlineBinnenkort, sub: deadlineTeLaat ? `${deadlineTeLaat} verlopen` : deadlineBinnenkort ? "binnen 7 dagen" : "niets dringends", rood: deadlineTeLaat > 0 },
          ].map((k, i) => (
            <div key={k.label} style={{ ["--i" as string]: i + 1 }} className="op-in bg-[#1f0f04]/70 p-3.5 sm:p-4">
              <k.icon className={`h-4 w-4 ${k.rood ? "text-red-400" : "text-orange-300"}`} />
              <div className="mt-2 text-2xl font-bold sm:text-3xl"><Teller waarde={k.n} /></div>
              <div className="text-xs font-semibold text-white/80">{k.label}</div>
              <div className="truncate text-[11px] text-white/45">{k.sub}</div>
            </div>
          ))}
        </div>

        {/* Twee tabbladen in de kop: vandaag nalopen of alle projecten */}
        <div className="mt-6 grid grid-cols-2 gap-1 rounded-2xl bg-black/30 p-1 ring-1 ring-white/10">
          {([
            ["vandaag", CalendarCheck, "Vandaag", `${afsprakenVandaag} afspraken`],
            ["projecten", Briefcase, "Projecten", `${werk.length} lopend`],
          ] as const).map(([k, Icon, titel, sub]) => (
            <button key={k} type="button" onClick={() => kiesTab(k)}
              className={`flex items-center justify-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition ${tab === k ? "bg-gradient-to-b from-orange-500 to-orange-600 text-white shadow-[0_8px_24px_-8px_rgba(249,115,22,.7)]" : "text-white/70 hover:bg-white/5 hover:text-white"}`}>
              <Icon className="h-4 w-4 shrink-0" />
              <span className="min-w-0">
                <span className="block text-sm font-bold leading-tight">{titel}</span>
                <span className={`block truncate text-[11px] leading-tight ${tab === k ? "text-white/80" : "text-white/45"}`}>{sub}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      {tab === "vandaag" ? (
        <Dagafspraken ingebed />
      ) : (
        <>
          {/* Eén werkbalk: zoeken, periode en soort werk */}
          <Card className="space-y-3 p-3 sm:p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
              <input value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek op naam, plaats, PD-nummer of medewerker…" className={veld + " pl-9 pr-9"} />
              {zoek && <button type="button" onClick={() => setZoek("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-400 hover:bg-ink-100" title="Wissen"><X className="h-4 w-4" /></button>}
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex shrink-0 rounded-xl bg-ink-100 p-1">
                <button type="button" onClick={() => setWeekMa(null)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${!weekMa ? "bg-brand-600 text-white shadow" : "text-ink-600"}`}>Alles</button>
                <button type="button" onClick={() => setWeekMa(weekMa ?? weekStartISO(dag))} className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${weekMa ? "bg-brand-600 text-white shadow" : "text-ink-600"}`}>Week</button>
              </div>
              {weekMa ? (
                <div className="flex min-w-0 flex-1 items-center gap-1">
                  <button type="button" onClick={() => setWeekMa(verschuifWeek(weekMa, -1))} className="rounded-lg p-2 text-ink-500 hover:bg-ink-100" aria-label="Vorige week"><ChevronLeft className="h-4 w-4" /></button>
                  <div className="min-w-0 flex-1 text-center">
                    <div className="text-sm font-bold text-ink-900">Week {weekNummer(weekMa)}</div>
                    <div className="truncate text-[11px] text-ink-500">{weekBereik(weekMa)}</div>
                  </div>
                  <button type="button" onClick={() => setWeekMa(verschuifWeek(weekMa, 1))} className="rounded-lg p-2 text-ink-500 hover:bg-ink-100" aria-label="Volgende week"><ChevronRight className="h-4 w-4" /></button>
                </div>
              ) : <span className="truncate text-xs text-ink-500">alle lopende projecten</span>}
            </div>
            {werkAlles.length > 0 && (
              <div className="space-y-2.5 border-t border-ink-100 pt-3">
                <div className="flex h-2 overflow-hidden rounded-full bg-ink-100">
                  {perSoort.map(({ s, n }) => <div key={s} className={`h-full transition-opacity ${SOORT_BALK[s]} ${soortFilter && soortFilter !== s ? "opacity-25" : ""}`} style={{ width: `${(n / Math.max(1, werk.length)) * 100}%` }} />)}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => setSoortFilter("")} className={`rounded-full px-3 py-1 text-xs font-semibold transition ${!soortFilter ? "bg-brand-600 text-white" : "bg-ink-100 text-ink-600 hover:bg-ink-200"}`}>Alles {werk.length}</button>
                  {perSoort.map(({ s, n }) => (
                    <button key={s} type="button" onClick={() => setSoortFilter(soortFilter === s ? "" : s)} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${soortFilter === s ? "bg-brand-600 text-white" : "bg-ink-100 text-ink-600 hover:bg-ink-200"}`}>
                      <span className={`h-2 w-2 rounded-full ${SOORT_BALK[s]}`} />{s} <span className="opacity-60">{n}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {weekMa && <p className="text-[11px] text-ink-400">Schouwafspraken tonen de afspraken voor week {weekNummer(weekMa) + 1} (ze worden een week vooruit gepland).</p>}
          </Card>

          {/* Het werk in twee banen */}
          {werkGefilterd.length === 0 ? (
            <Card className="p-8 text-center text-sm text-ink-500">{q ? "Niets gevonden met deze zoekterm." : weekMa ? `Geen afspraken of bezorgde brieven in week ${weekNummer(weekMa)}.` : "Er loopt op dit moment geen werk."}</Card>
          ) : (
            <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              {banen.map((b) => (
                <div key={b.key} className="min-w-0 space-y-3">
                  <div className="flex items-center gap-2 px-1">
                    <span className={`h-2.5 w-2.5 rounded-full ${b.stip}`} />
                    <h3 className="whitespace-nowrap text-sm font-bold uppercase tracking-wide text-ink-700">{b.titel}</h3>
                    <span className="rounded-full bg-ink-100 px-2 py-0.5 text-xs font-bold tabular-nums text-ink-600">{b.lijst.length}</span>
                    <span className="ml-auto hidden min-w-0 truncate text-xs text-ink-400 sm:inline">{b.uitleg}</span>
                  </div>
                  {b.lijst.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-ink-200 p-5 text-center text-xs text-ink-400">Niets in deze baan</div>
                  ) : (
                    <div className={`grid gap-3 md:grid-cols-2 ${b.key === "loopt" ? "xl:grid-cols-2" : "xl:grid-cols-1"}`}>
                      {b.lijst.map((w, i) => <WerkKaart key={w.id} i={i} w={w} naamVanUser={naamVanUser} dag={dag} over7={over7} onOpen={() => navigeer(w.nav.key, w.nav.target)} />)}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

const SOORT_BALK: Record<WerkSoort, string> = {
  Brieven: "bg-orange-500",
  Bodemonderzoek: "bg-amber-400",
  Schouwafspraken: "bg-sky-400",
  Buurtaanpak: "bg-violet-400",
  Gasleidingen: "bg-red-500",
  Saneren: "bg-teal-400",
  TAUW: "bg-lime-400",
};

const SOORT_KLEUR: Record<WerkSoort, string> = {
  Brieven: "bg-orange-50 text-orange-700",
  Bodemonderzoek: "bg-amber-50 text-amber-800",
  Schouwafspraken: "bg-sky-50 text-sky-700",
  Buurtaanpak: "bg-violet-50 text-violet-700",
  Gasleidingen: "bg-red-50 text-red-700",
  Saneren: "bg-teal-50 text-teal-700",
  TAUW: "bg-lime-50 text-lime-800",
};

function WerkKaart({ w, naamVanUser, dag, over7, onOpen, i = 0 }: { i?: number; w: WerkItem; naamVanUser: (id: string) => string; dag: string; over7: string; onOpen: () => void }) {
  const pct = w.totaal ? Math.round((w.klaar / w.totaal) * 100) : 0;
  const dl = w.deadline;
  const dlKleur = !dl || w.bijBoekhouding ? "text-ink-500" : dl < dag ? "font-semibold text-red-600" : dl <= over7 ? "font-semibold text-amber-700" : "text-ink-500";
  const voornamen = w.mensen.map((id) => naamVanUser(id).split(" ")[0]);
  return (
    <button type="button" onClick={onOpen} style={{ ["--i" as string]: Math.min(i, 8) }} className="op-in group flex w-full min-w-0 flex-col gap-3 rounded-2xl border border-ink-200 bg-white p-4 text-left shadow-card transition hover:border-brand-300 hover:shadow-cardhover">
      <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5">
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${SOORT_KLEUR[w.soort]}`}>{w.soort}</span>
        {w.pd && <span className="rounded-md bg-ink-900 px-1.5 py-0.5 text-[11px] font-bold tracking-wide text-white">{pdTekst(w.pd)}</span>}
        <span className="ml-auto shrink-0"><Badge tone={w.statusTone}>{w.status}</Badge></span>
      </div>
      <div className="w-full min-w-0">
        <div className="truncate font-semibold text-ink-900">{w.naam}</div>
        {w.sub && <div className="truncate text-xs text-ink-500">{w.sub}</div>}
      </div>
      {w.week && (
        <div className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 ${w.week.n ? "bg-brand-50" : "bg-ink-50"}`}>
          <span className={`text-xs font-semibold first-letter:uppercase ${w.week.n ? "text-brand-800" : "text-ink-500"}`}>{w.week.tekst}</span>
          <span className={`text-lg font-bold tabular-nums ${w.week.n ? "text-brand-700" : "text-ink-400"}`}>{w.week.n}</span>
        </div>
      )}
      {w.totaal === 0 && <div className="text-xs font-semibold text-ink-600">{w.klaar} {w.eenheid} in totaal</div>}
      {w.totaal > 0 && (
        <div className="w-full">
          <div className="mb-1.5 flex w-full items-baseline justify-between gap-3">
            <span className="text-xs text-ink-500"><span className="font-semibold text-ink-800">{w.klaar}</span> van {w.totaal} {w.eenheid}</span>
            <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums ${pct === 100 ? "bg-green-50 text-green-700" : "bg-brand-50 text-brand-700"}`}>{pct}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-ink-100"><div className={`op-balk h-full rounded-full ${pct === 100 ? "bg-green-500" : "bg-brand-500"}`} style={{ width: `${pct}%` }} /></div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <span className={`inline-flex items-center gap-1 ${w.mensen.length ? "text-ink-600" : "text-ink-400"}`}><Users className="h-3.5 w-3.5" /> {voornamen.length ? voornamen.join(", ") : "Niemand toegewezen"}</span>
        {dl && <span className={`inline-flex items-center gap-1 ${dlKleur}`}><CalendarClock className="h-3.5 w-3.5" /> {dl < dag && !w.bijBoekhouding ? "verlopen " : ""}{dl.split("-").reverse().join("-")}</span>}
        <ChevronRight className="ml-auto h-4 w-4 text-ink-300 group-hover:text-brand-600" />
      </div>
    </button>
  );
}
