import { pdTekst } from "../lib/pd";
import { ProjectInzichten } from "../components/ProjectInzichten";
import { useMemo, useState } from "react";
import { Briefcase, Users, Receipt, AlertTriangle, Search, X, CalendarClock, CalendarCheck, ChevronLeft, ChevronRight } from "lucide-react";
import { lopendWerk, type WerkItem, type WerkSoort, type WeekKeuze } from "../lib/werkOverzicht";
import { weekStartISO, weekEindISO, verschuifWeek, weekNummer, weekBereik, toISO } from "../lib/week";
import { useApp } from "../store/AppContext";
import { useNav } from "../store/NavContext";
import { Card, Badge } from "../components/ui";
import { Teller } from "../components/Teller";
import { HudKop, HudRing, HudSegmenten } from "../components/Hud";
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
  const metTotaal = werk.filter((w) => w.totaal > 0);
  const gemPct = metTotaal.length ? Math.round((metTotaal.reduce((t, w) => t + Math.min(w.klaar, w.totaal), 0) / metTotaal.reduce((t, w) => t + w.totaal, 0)) * 100) : 0;
  const initialen = (id: string) => naamVanUser(id).split(" ").filter(Boolean).map((d) => d[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Kop met kerncijfers, verdeling per soort werk en de mensen die erop zitten */}
      <section className="hud op-in overflow-hidden rounded-3xl p-5 sm:p-7">
        <span className="hud-hoeken" />
        <span className="hud-scan" />
        <div className="mw-gloed pointer-events-none absolute -left-20 -top-28 -z-10 h-80 w-80 rounded-full bg-[radial-gradient(closest-side,rgba(240,138,36,0.3),transparent)]" />
        <div className="relative">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[.07] pb-3">
            <div className="hud-label flex items-center gap-2"><span className="hud-puls inline-block h-1.5 w-1.5 rounded-full bg-green-400" /> Projectbeheer · regiecentrum</div>
            <div className="hud-mono text-[10px] uppercase tracking-widest text-white/40">{werk.length} dossiers · {alleMensen.size} mensen</div>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-5">
            <div className="flex min-w-0 items-center gap-5">
              <HudRing pct={gemPct} maat={92} dikte={6}>
                <div className="text-center leading-none"><div className="hud-mono text-xl font-bold text-white">{gemPct}%</div><div className="hud-label mt-1 !text-[8px]">gereed</div></div>
              </HudRing>
              <div className="min-w-0">
                <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Al het lopende werk</h2>
                <p className="mt-1 text-sm text-white/55">Eén plek voor voortgang, bezetting, deadlines en boekhouding.</p>
              </div>
            </div>
            {alleMensen.size > 0 && (
              <div className="flex items-center">
                {[...alleMensen].slice(0, 7).map((id, i) => (
                  <span key={id} title={naamVanUser(id)} style={{ zIndex: 10 - i }} className="-ml-2 flex h-9 w-9 items-center justify-center rounded-full border border-orange-400/50 bg-[#1a0d03] text-[11px] font-bold text-orange-200 shadow-[0_0_0_2px_#150a02] first:ml-0">{initialen(id)}</span>
                ))}
                {alleMensen.size > 7 && <span className="-ml-2 flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-[#1a0d03] text-[11px] font-bold shadow-[0_0_0_2px_#150a02]">+{alleMensen.size - 7}</span>}
              </div>
            )}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { icon: Briefcase, label: "Lopend werk", n: werk.length, sub: `${soorten.length} onderdelen` },
              { icon: Users, label: "Mensen ingezet", n: alleMensen.size, sub: "op dit werk" },
              { icon: Receipt, label: "Bij boekhouding", n: bijBoekhouding, sub: "klaar om te factureren" },
              { icon: AlertTriangle, label: "Deadlines", n: deadlineTeLaat + deadlineBinnenkort, sub: deadlineTeLaat ? `${deadlineTeLaat} verlopen` : deadlineBinnenkort ? "binnen 7 dagen" : "niets dringends", rood: deadlineTeLaat > 0 },
            ].map((k, i) => (
              <div key={k.label} style={{ ["--i" as string]: i + 1 }} className={`hud-vak op-in relative overflow-hidden rounded-xl p-3.5 sm:p-4 ${k.rood ? "!border-red-400/40" : ""}`}>
                <span className={`absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent to-transparent ${k.rood ? "via-red-400/70" : "via-orange-400/60"}`} />
                <div className="flex items-center justify-between"><span className="hud-label">{String(i + 1).padStart(2, "0")}</span><k.icon className={`h-3.5 w-3.5 ${k.rood ? "text-red-400" : "text-orange-300/80"}`} /></div>
                <div className={`hud-mono mt-2 text-3xl font-bold ${k.rood ? "text-red-300" : "text-white"}`}><Teller waarde={k.n} /></div>
                <div className="text-xs font-semibold text-white/80">{k.label}</div>
                <div className="truncate text-[11px] text-white/40">{k.sub}</div>
              </div>
            ))}
          </div>

          {/* Twee tabbladen in de kop: vandaag nalopen of alle projecten */}
          <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl border border-white/[.08] bg-black/30 p-1">
            {([
              ["vandaag", CalendarCheck, "Vandaag", `${afsprakenVandaag} afspraken`],
              ["projecten", Briefcase, "Projecten", `${werk.length} lopend`],
            ] as const).map(([k, Icon, titel, sub]) => (
              <button key={k} type="button" onClick={() => kiesTab(k)} aria-pressed={tab === k}
                className={`relative flex items-center justify-center gap-2.5 overflow-hidden rounded-lg px-3 py-2.5 text-left transition ${tab === k ? "bg-gradient-to-b from-orange-500 to-orange-600 text-white shadow-[0_0_24px_-6px_rgba(249,115,22,.8)]" : "text-white/65 hover:bg-white/[.05] hover:text-white"}`}>
                <Icon className="h-4 w-4 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-sm font-bold leading-tight">{titel}</span>
                  <span className={`hud-mono block truncate text-[10px] uppercase leading-tight tracking-wider ${tab === k ? "text-white/80" : "text-white/40"}`}>{sub}</span>
                </span>
              </button>
            ))}
          </div>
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
                  <HudKop nr={b.key === "loopt" ? "A" : "B"} titel={`${b.titel} · ${b.lijst.length}`} rechts={<span className="hidden min-w-0 truncate text-[11px] text-ink-400 sm:inline">{b.uitleg}</span>} />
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

      {/* Inzichten en het logboek van ingediende afspraken — alleen voor Tijn, Remon, Roxanne en Willem. */}
      <ProjectInzichten />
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
  Brieven: "border-orange-400/40 text-orange-300",
  Bodemonderzoek: "border-amber-300/40 text-amber-200",
  Schouwafspraken: "border-sky-300/40 text-sky-200",
  Buurtaanpak: "border-violet-300/40 text-violet-200",
  Gasleidingen: "border-red-400/40 text-red-300",
  Saneren: "border-teal-300/40 text-teal-200",
  TAUW: "border-lime-300/40 text-lime-200",
};

function WerkKaart({ w, naamVanUser, dag, over7, onOpen, i = 0 }: { i?: number; w: WerkItem; naamVanUser: (id: string) => string; dag: string; over7: string; onOpen: () => void }) {
  const pct = w.totaal ? Math.round((w.klaar / w.totaal) * 100) : 0;
  const dl = w.deadline;
  const dlKleur = !dl || w.bijBoekhouding ? "text-white/45" : dl < dag ? "font-semibold text-red-300" : dl <= over7 ? "font-semibold text-amber-300" : "text-white/45";
  const voornamen = w.mensen.map((id) => naamVanUser(id).split(" ")[0]);
  const af = pct === 100 || w.bijBoekhouding;
  return (
    <button type="button" onClick={onOpen} style={{ ["--i" as string]: Math.min(i, 8) }} className="hud op-in group flex w-full min-w-0 flex-col gap-3 overflow-hidden rounded-2xl p-4 text-left transition duration-300 hover:-translate-y-0.5 hover:border-orange-400/50 hover:shadow-[0_0_0_1px_rgba(251,146,60,.2),0_22px_44px_-26px_rgba(251,146,60,.6)]">
      <span className={`absolute inset-y-3 left-0 w-[3px] rounded-r ${SOORT_BALK[w.soort]}`} />
      <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5">
        <span className={`hud-mono rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${SOORT_KLEUR[w.soort]}`}>{w.soort}</span>
        {w.pd && <span className="hud-mono rounded-md bg-white/[.08] px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-white/85">{pdTekst(w.pd)}</span>}
        <span className="ml-auto shrink-0"><Badge tone={w.statusTone}>{w.status}</Badge></span>
      </div>
      <div className="flex w-full min-w-0 items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold text-white">{w.naam}</div>
          {w.sub && <div className="truncate text-xs text-white/45">{w.sub}</div>}
        </div>
        {w.totaal > 0 && (
          <HudRing pct={pct} maat={50} dikte={4} kleur={af ? "#4ade80" : "#fb923c"}>
            <span className={`hud-mono text-[11px] font-bold ${af ? "text-green-300" : "text-white"}`}>{pct}%</span>
          </HudRing>
        )}
      </div>
      {w.week && (
        <div className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 ${w.week.n ? "border-orange-400/30 bg-orange-500/[.08]" : "border-white/[.06] bg-white/[.02]"}`}>
          <span className={`text-xs font-semibold first-letter:uppercase ${w.week.n ? "text-orange-200" : "text-white/45"}`}>{w.week.tekst}</span>
          <span className={`hud-mono text-lg font-bold ${w.week.n ? "text-orange-300" : "text-white/35"}`}>{w.week.n}</span>
        </div>
      )}
      {w.totaal === 0 && <div className="hud-mono text-xs font-semibold text-white/60">{w.klaar} {w.eenheid} in totaal</div>}
      {w.totaal > 0 && (
        <div className="w-full">
          <HudSegmenten klaar={w.klaar} totaal={w.totaal} blokken={28} groen={af} hoog={5} />
          <div className="hud-mono mt-1.5 flex justify-between text-[10px] tracking-wider text-white/45">
            <span><b className="text-white/85">{w.klaar}</b> / {w.totaal} {w.eenheid}</span>
            <span>{Math.max(0, w.totaal - w.klaar)} te gaan</span>
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/[.06] pt-2.5 text-xs">
        <span className={`inline-flex items-center gap-1 ${w.mensen.length ? "text-white/65" : "text-white/35"}`}><Users className="h-3.5 w-3.5" /> {voornamen.length ? voornamen.join(", ") : "Niemand toegewezen"}</span>
        {dl && <span className={`hud-mono inline-flex items-center gap-1 ${dlKleur}`}><CalendarClock className="h-3.5 w-3.5" /> {dl < dag && !w.bijBoekhouding ? "verlopen " : ""}{dl.split("-").reverse().join("-")}</span>}
        <ChevronRight className="ml-auto h-4 w-4 text-white/25 transition group-hover:translate-x-0.5 group-hover:text-orange-300" />
      </div>
    </button>
  );
}
