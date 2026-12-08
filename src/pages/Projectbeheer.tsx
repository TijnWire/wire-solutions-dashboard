import { useMemo, useState } from "react";
import { Briefcase, Users, Receipt, AlertTriangle, Search, X, CalendarClock, ChevronRight, ChevronLeft } from "lucide-react";
import { lopendWerk, type WerkItem, type WerkSoort, type WeekKeuze } from "../lib/werkOverzicht";
import { weekStartISO, weekEindISO, verschuifWeek, weekNummer, weekBereik } from "../lib/week";
import { useApp } from "../store/AppContext";
import { useNav } from "../store/NavContext";
import { Card, Badge } from "../components/ui";
import { StatCard } from "../components/StatCard";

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

  return (
    <div className="space-y-3 sm:space-y-6">
      <div>
        <h2 className="text-xl font-bold text-ink-900">Projectbeheer</h2>
        <p className="text-sm text-ink-500">Al het lopende werk op één plek — brieven, bodemonderzoeken, buurtaanpak, gasleidingen, saneren en schouwafspraken: wie erop zit, hoeveel afspraken er gemaakt zijn, deadlines en wat bij de boekhouding ligt.</p>
      </div>

      {/* Kerncijfers */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Briefcase} label="Lopend werk" value={String(werk.length)} sub={`${soorten.length} onderdelen`} tone="green" />
        <StatCard icon={Users} label="Mensen ingezet" value={String(alleMensen.size)} tone="indigo" />
        <StatCard icon={Receipt} label="Bij boekhouding" value={String(bijBoekhouding)} sub="klaar om te factureren" tone="amber" />
        <StatCard icon={AlertTriangle} label="Deadlines" value={String(deadlineTeLaat + deadlineBinnenkort)} sub={deadlineTeLaat ? `${deadlineTeLaat} verlopen · ${deadlineBinnenkort} deze week` : deadlineBinnenkort ? `${deadlineBinnenkort} binnen 7 dagen` : "niets dringends"} tone={deadlineTeLaat ? "red" : deadlineBinnenkort ? "amber" : "green"} />
      </div>

      {/* Zoeken */}
      <Card className="p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek op naam, plaats, PD-nummer of medewerker…" className={veld + " pl-9 pr-9"} />
          {zoek && <button type="button" onClick={() => setZoek("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-400 hover:bg-ink-100" title="Wissen"><X className="h-4 w-4" /></button>}
        </div>
      </Card>

      {/* Week kiezen */}
      <Card className="flex flex-wrap items-center gap-2 p-3">
        <CalendarClock className="ml-1 h-4 w-4 text-ink-400" />
        <button type="button" onClick={() => setWeekMa(null)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${!weekMa ? "bg-brand-600 text-white" : "text-ink-600 hover:bg-ink-100"}`}>Alle weken</button>
        <div className="flex items-center rounded-xl border border-ink-200 bg-white">
          <button type="button" aria-label="Vorige week" onClick={() => setWeekMa(verschuifWeek(weekMa ?? weekStartISO(dag), -1))} className="rounded-l-xl p-2 text-ink-500 hover:bg-ink-50"><ChevronLeft className="h-4 w-4" /></button>
          <button type="button" onClick={() => setWeekMa(weekStartISO(dag))} className={`min-w-[150px] px-3 py-1.5 text-sm font-semibold ${weekMa ? "text-brand-700" : "text-ink-700"}`}>
            {weekMa ? `Week ${weekNummer(weekMa)}${weekMa === weekStartISO(dag) ? " · deze week" : ""}` : `Deze week (${weekNummer(dag)})`}
          </button>
          <button type="button" aria-label="Volgende week" onClick={() => setWeekMa(verschuifWeek(weekMa ?? weekStartISO(dag), 1))} className="rounded-r-xl p-2 text-ink-500 hover:bg-ink-50"><ChevronRight className="h-4 w-4" /></button>
        </div>
        {weekMa && <span className="text-xs text-ink-500">{weekBereik(weekMa)} · schouwafspraken tonen de afspraken voor week {weekNummer(weekMa) + 1} (ze worden een week vooruit gepland)</span>}
      </Card>

      {/* Lopend werk uit alle onderdelen */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="mr-1 text-sm font-bold text-ink-900">Lopend werk</h3>
          {(["", ...soorten] as ("" | WerkSoort)[]).map((s) => (
            <button key={s || "alle"} type="button" onClick={() => setSoortFilter(s)} className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${soortFilter === s ? "bg-brand-600 text-white" : "border border-ink-200 bg-white text-ink-600 hover:bg-ink-50"}`}>
              {s || "Alles"} <span className="opacity-70">{s ? werk.filter((w) => w.soort === s).length : werk.length}</span>
            </button>
          ))}
        </div>
        {werkGefilterd.length === 0 ? (
          <Card className="p-8 text-center text-sm text-ink-500">{q ? "Niets gevonden met deze zoekterm." : weekMa ? `Geen afspraken of bezorgde brieven in week ${weekNummer(weekMa)}.` : "Er loopt op dit moment geen werk."}</Card>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {werkGefilterd.map((w) => <WerkKaart key={w.id} w={w} naamVanUser={naamVanUser} dag={dag} over7={over7} onOpen={() => navigeer(w.nav.key, w.nav.target)} />)}
          </div>
        )}
      </div>
    </div>
  );
}

const SOORT_KLEUR: Record<WerkSoort, string> = {
  Brieven: "bg-orange-50 text-orange-700",
  Bodemonderzoek: "bg-amber-50 text-amber-800",
  Schouwafspraken: "bg-sky-50 text-sky-700",
  Buurtaanpak: "bg-violet-50 text-violet-700",
  Gasleidingen: "bg-red-50 text-red-700",
  Saneren: "bg-teal-50 text-teal-700",
  TAUW: "bg-lime-50 text-lime-800",
};

function WerkKaart({ w, naamVanUser, dag, over7, onOpen }: { w: WerkItem; naamVanUser: (id: string) => string; dag: string; over7: string; onOpen: () => void }) {
  const pct = w.totaal ? Math.round((w.klaar / w.totaal) * 100) : 0;
  const dl = w.deadline;
  const dlKleur = !dl || w.bijBoekhouding ? "text-ink-500" : dl < dag ? "font-semibold text-red-600" : dl <= over7 ? "font-semibold text-amber-700" : "text-ink-500";
  const voornamen = w.mensen.map((id) => naamVanUser(id).split(" ")[0]);
  return (
    <button type="button" onClick={onOpen} className="group flex w-full min-w-0 flex-col gap-3 rounded-2xl border border-ink-200 bg-white p-4 text-left shadow-card transition hover:border-brand-300 hover:shadow-cardhover">
      <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5">
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${SOORT_KLEUR[w.soort]}`}>{w.soort}</span>
        {w.pd && <span className="rounded-md bg-ink-900 px-1.5 py-0.5 text-[11px] font-bold tracking-wide text-white">{w.pd}</span>}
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
          <div className="h-2 w-full overflow-hidden rounded-full bg-ink-100"><div className={`h-full rounded-full ${pct === 100 ? "bg-green-500" : "bg-brand-500"}`} style={{ width: `${pct}%` }} /></div>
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
