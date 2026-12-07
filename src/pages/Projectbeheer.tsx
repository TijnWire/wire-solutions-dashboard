import { useMemo, useState } from "react";
import { Briefcase, Users, Receipt, AlertTriangle, Search, X, CalendarClock, ChevronRight } from "lucide-react";
import { lopendWerk, type WerkItem, type WerkSoort } from "../lib/werkOverzicht";
import { useApp } from "../store/AppContext";
import { useNav } from "../store/NavContext";
import { Card, Badge } from "../components/ui";
import { StatCard } from "../components/StatCard";

const veld = "w-full rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100";

// Boekhouding-overzicht van alle lopende projecten: bezetting, uurtarief, PD-nummer en gekoppelde facturen.
export function Projectbeheer() {
  const { users, rondes, schouwMappen, schouwafspraken, buurtaanpak, gasProjecten, gasAdressen, saneringen, tauwOpdrachten } = useApp();
  const [soortFilter, setSoortFilter] = useState<"" | WerkSoort>("");
  const werk = useMemo(() => lopendWerk({ rondes, schouwMappen, schouwafspraken, buurtaanpak, gasProjecten, gasAdressen, saneringen, tauwOpdrachten }), [rondes, schouwMappen, schouwafspraken, buurtaanpak, gasProjecten, gasAdressen, saneringen, tauwOpdrachten]);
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
          <Card className="p-8 text-center text-sm text-ink-500">{q ? "Niets gevonden met deze zoekterm." : "Er loopt op dit moment geen werk."}</Card>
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
    <button type="button" onClick={onOpen} className="group flex flex-col gap-2.5 rounded-2xl border border-ink-200 bg-white p-4 text-left shadow-card transition hover:border-brand-300 hover:shadow-cardhover">
      <div className="flex items-center gap-2">
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${SOORT_KLEUR[w.soort]}`}>{w.soort}</span>
        {w.pd && <span className="rounded-md bg-ink-900 px-1.5 py-0.5 text-[11px] font-bold tracking-wide text-white">{w.pd}</span>}
        <span className="ml-auto"><Badge tone={w.statusTone}>{w.status}</Badge></span>
      </div>
      <div className="min-w-0">
        <div className="truncate font-semibold text-ink-900">{w.naam}</div>
        {w.sub && <div className="truncate text-xs text-ink-500">{w.sub}</div>}
      </div>
      {w.totaal === 0 && <div className="text-xs font-semibold text-ink-600">{w.klaar} {w.eenheid}</div>}
      {w.totaal > 0 && (
        <div>
          <div className="mb-1 flex justify-between text-xs text-ink-500"><span>{w.klaar} van {w.totaal} {w.eenheid}</span><span className="font-semibold text-ink-700">{pct}%</span></div>
          <div className="h-1.5 overflow-hidden rounded-full bg-ink-100"><div className={`h-full rounded-full ${pct === 100 ? "bg-green-500" : "bg-brand-500"}`} style={{ width: `${pct}%` }} /></div>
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
