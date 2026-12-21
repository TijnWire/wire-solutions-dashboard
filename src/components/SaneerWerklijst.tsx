import { useState, type ReactNode } from "react";
import { Check, Mail, Search, Loader2, MapPin, CalendarX, X, CheckSquare, Square, Trash2, Home, PhoneCall, CalendarCheck2, DoorOpen } from "lucide-react";
import { useApp } from "../store/AppContext";
import { schrijfLog } from "../lib/dossierChecklist";
import { wijzigFlowAdres, startRonde, type FlowAdres } from "../lib/saneerflowWerk";
import { DatumKiezer } from "./DatumKiezer";
import { Bevestig } from "./ui";

// Alleen wat we van een groep nodig hebben. Het dossier levert een lichtere vorm dan de volledige
// Cluster, en die hoeven we hier niet compleet te maken om een naam en een datum te tonen.
type WerkGroep = { id: string; naam: string; toegewezen_aan: string | null; definitieve_datum: string };

// Saneren — één werklijst voor alle adressen van een dossier.
// ─────────────────────────────────────────────────────────────────────────────
// Het was eerst een stappenplan: "Langs de deur" was een pagina, "Bellen" was een andere pagina, en
// je moest bovenin van de één naar de ander klikken. Maar het is één stapel adressen. Of je bij een
// adres moet aanbellen of moet bellen hangt alleen af van of je het nummer hebt — dat is geen andere
// stap in het werk, dat is een eigenschap van dat ene adres. En zodra je aan de deur een nummer
// opschrijft verhuist het adres van de ene pagina naar de andere, waardoor het onder je handen
// wegschuift.
//
// Dus: één lijst. De knoppen bovenin verbergen alleen wat je nu even niet hoeft te zien.
//
// ── WAT JE AAN DE DEUR DOET ──
// Er zijn precies drie uitkomsten, en die staan alle drie op de regel:
//   1. Ze doen open en gaan akkoord met de dag  → Afgesproken
//   2. Ze doen open maar willen gebeld worden   → nummer invullen, hij schuift naar Te bellen
//   3. Niemand thuis                            → Kaartje in de bus, dat ze ons terugbellen
// Meer smaken zijn er niet, dus meer knoppen horen er ook niet te zijn.

// Wat je in de lijst ziet (21-12-2026, zo eenvoudig mogelijk): alles, wat nog open staat, of wat is afgesproken.
export type Beeld = "alles" | "open" | "afgesproken";
type Stand = "deur" | "bellen" | "klaar";
// Kaartjes in de bus: er kunnen er meerdere zijn. Ze staan als datums achter elkaar in kaartje_op.
export const kaartjes = (a: { kaartje_op?: string }) => (a.kaartje_op ?? "").split(",").map((x) => x.trim()).filter(Boolean);
const vandaagIso = () => new Date().toISOString().slice(0, 10);
export const kaartjeErbij = (a: FlowAdres): Partial<FlowAdres> => ({ kaartje_op: [...kaartjes(a), vandaagIso()].join(","), bezoeken: (a.bezoeken || 0) + 1 });
const kaartjeEraf = (a: FlowAdres): Partial<FlowAdres> => ({ kaartje_op: kaartjes(a).slice(0, -1).join(",") });

const adresTekst = (a: FlowAdres) => `${a.straat} ${a.huisnummer}${a.toevoeging}`.replace(/\s+/g, " ").trim();

// "di 14 sep" — kort genoeg voor op een knop, en met de weekdag erbij, want dát is wat een bewoner
// aan de deur onthoudt. Een datum in cijfers zegt niemand iets als je hem hardop moet uitspreken.
const dagKort = (iso: string) => {
  if (!iso) return "";
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso
    : d.toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
};

// Een Nederlands nummer is 10 cijfers vanaf de 0, of 11 vanaf 31. Zodra het compleet is hoeft er
// niemand meer op "bewaren" te drukken — aan een deur, met een telefoon in je hand, is dat precies
// de handeling die je vergeet.
const cijfers = (t: string) => t.replace(/\D/g, "");
export function nummerCompleet(t: string): boolean {
  const c = cijfers(t);
  return (c.startsWith("31") && c.length === 11) || (c.startsWith("0") && c.length === 10);
}

// In welk beeld hoort dit adres?
export function beeldVan(a: FlowAdres): Stand {
  if (a.belstatus === "akkoord") return "klaar";
  return a.telefoon.trim() ? "bellen" : "deur";
}

// De zeef hoort bij de kop en niet bij de lijst: staat hij in de lijst, dan schuift hij bij het
// scrollen onder de vastgezette kop door en zie je hem half. Hij wordt daarom apart aangeleverd en
// bovenin meegezet, zodat kop en zeef één blok zijn dat blijft staan.
export function WerklijstZeef({ adressen, beeld, setBeeld, zoek, setZoek }: {
  adressen: FlowAdres[];
  beeld: Beeld; setBeeld: (b: Beeld) => void;
  zoek: string; setZoek: (z: string) => void;
}) {
  const afgesproken = adressen.filter((a) => beeldVan(a) === "klaar").length;
  // Eerst het geheel, dan de volgorde waarin het werk loopt: langs de deur, daarna bellen, en dan is
  // het klaar. Zo lees je de balk van links naar rechts als het verloop van een dossier.
  const knopjes = ([
    ["alles", "Alles", adressen.length],
    ["open", "Open", adressen.length - afgesproken],
    ["afgesproken", "Afgesproken", afgesproken],
  ] as const);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {knopjes.map(([k, label, n]) => (
        <button key={k} type="button" onClick={() => setBeeld(k)}
          className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-bold transition-colors ${
            beeld === k ? "bg-brand-600 text-white" : "bg-white text-ink-600 ring-1 ring-ink-200 hover:bg-ink-50"}`}>
          {label}
          <span className={`rounded-full px-1.5 text-xs ${beeld === k ? "bg-white/25" : "bg-ink-100 text-ink-500"}`}>{n}</span>
        </button>
      ))}

      {/* Zoeken staat links, direct boven de adressen waar het over gaat. Rechts naast de knoppen
          keek je er telkens overheen — daar zit op een laptop een halve meter niets tussen. */}
      <div className="relative w-full sm:w-72">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
        <input value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Straat, bewoner of nummer…"
          className="w-full rounded-xl border border-ink-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-400" />
      </div>

    </div>
  );
}

export function SaneerWerklijst({ adressen, clusters, naamVan, onWijzig, beeld, setBeeld, zoek, uitvoering, starttijd, pd, pdfKnop }: {
  pd?: string; pdfKnop?: ReactNode;
  adressen: FlowAdres[];
  clusters: WerkGroep[];
  uitvoering: string;   // de dag die op het dossier staat, zolang de groep er zelf nog geen heeft
  starttijd: string;
  naamVan: (id?: string | null) => string;
  onWijzig: () => void;
  beeld: Beeld; setBeeld: (b: Beeld) => void;
  zoek: string;
}) {
  const [bezig, setBezig] = useState<string>("");
  // Naam, telefoon en opmerking typ je direct in de kaart; bij het verlaten van het vak wordt het bewaard.
  const app = useApp();
  const [invoer, setInvoer] = useState<Record<string, { bewoner: string; telefoon: string; opmerking: string }>>({});
  const [bewaard, setBewaard] = useState<Record<string, "bezig" | "ok" | "fout">>({});
  // Eén bewoner die niet kan, maakt de dag voor het hele portiek ongeldig — er wordt in één keer
  // gesaneerd, dus half is niets. Dit houdt bij welke groep een nieuwe dag zoekt.
  const [nieuweDag, setNieuweDag] = useState<{ clusterId: string; datum: string } | null>(null);
  const [dagBezig, setDagBezig] = useState(false);
  const [dagFout, setDagFout] = useState("");
  // Meerdere adressen tegelijk. In een portiek doe je vaak in één keer dezelfde handeling — vier
  // deuren op rij waar niemand thuis was, of een hele galerij die al akkoord is. Dat één voor één
  // aantikken is werk dat de app hoort te doen.
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [bulkBezig, setBulkBezig] = useState(false);
  // Welk adres staat op het punt uit de lijst te gaan? Verwijderen is hier zacht — de regel blijft in
  // de database — maar uit de lijst is uit de lijst, en dat wil je niet per ongeluk doen terwijl je
  // met een telefoon in je hand op een galerij staat.
  const [teVerwijderen, setTeVerwijderen] = useState<FlowAdres | null>(null);

  // Het beeld waar niets meer in staat, hoef je niet open te houden. Heb je alle deuren gehad, dan
  // sta je vanzelf in de bellijst — dat is immers waar het werk dan ligt.

  const q = zoek.trim().toLowerCase();
  const lijst = adressen
    .filter((a) => beeld === "alles" || (beeld === "afgesproken" ? beeldVan(a) === "klaar" : beeldVan(a) !== "klaar"))
    .filter((a) => !q || `${adresTekst(a)} ${a.postcode} ${a.bewoner} ${a.telefoon}`.toLowerCase().includes(q));

  const clusterVan = (a: FlowAdres) => clusters.find((k) => k.id === a.cluster_id);

  // We rekenen altijd met wat je nú ziet: wissel je van beeld of typ je in het zoekveld, dan neemt
  // een selectie van daarvoor nooit stiekem iets mee dat buiten beeld staat.
  const gekozen = lijst.filter((a) => sel.has(a.id));
  const allesAan = lijst.length > 0 && gekozen.length === lijst.length;
  const kies = (id: string) => setSel((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const kiesAlles = () => setSel(allesAan ? new Set() : new Set(lijst.map((a) => a.id)));

  const bulk = async (maak: (a: FlowAdres) => Partial<FlowAdres>) => {
    setBulkBezig(true);
    for (const a of gekozen) await wijzigFlowAdres(a.id, maak(a));
    setBulkBezig(false);
    setSel(new Set());
    onWijzig();
  };

  const inGroep = (clusterId: string) => adressen.filter((a) => a.cluster_id === clusterId);

  // Een nieuwe ronde starten zet de hele groep terug op "nog af te spreken" en wist de oude dag.
  // Telefoonnummers, namen en het kaartje in de bus blijven staan: die hangen aan het adres en niet
  // aan de dag, dus je hoeft nooit opnieuw langs de deur voor een nummer dat je al had.
  const startNieuweDag = async () => {
    if (!nieuweDag?.datum) return;
    setDagBezig(true); setDagFout("");
    const r = await startRonde(nieuweDag.clusterId, nieuweDag.datum);
    setDagBezig(false);
    if (!r.ok) { setDagFout(r.fout ?? "Het starten van een nieuwe ronde mislukte."); return; }
    setNieuweDag(null);
    setBeeld("open");
    onWijzig();
  };

  const zet = async (a: FlowAdres, patch: Partial<FlowAdres>) => {
    setBezig(a.id);
    await wijzigFlowAdres(a.id, patch);
    setBezig("");
    onWijzig();
  };

  const schoon = (o: string) => (/^wijk:/i.test(o) ? "" : o);
  const waardeVan = (a: FlowAdres) => invoer[a.id] ?? { bewoner: a.bewoner, telefoon: a.telefoon, opmerking: schoon(a.opmerking ?? "") };
  const bewaarVelden = async (a: FlowAdres) => {
    const w = waardeVan(a);
    const patch: Partial<FlowAdres> = {};
    if (w.bewoner.trim() !== a.bewoner) patch.bewoner = w.bewoner.trim();
    if (w.telefoon.trim() !== a.telefoon) patch.telefoon = w.telefoon.trim();
    if (w.opmerking.trim() !== schoon(a.opmerking ?? "")) patch.opmerking = w.opmerking.trim();
    if (!Object.keys(patch).length) return;
    setBewaard((s) => ({ ...s, [a.id]: "bezig" }));
    const r = await wijzigFlowAdres(a.id, patch);
    setBewaard((s) => ({ ...s, [a.id]: r.ok ? "ok" : "fout" }));
    if (r.ok) {
      if (patch.opmerking && pd) schrijfLog(app, pd, { soort: "opmerking", door: app.currentUser?.naam, tekst: `${adresTekst(a)}: ${patch.opmerking}` });
      setInvoer((v) => { const n = { ...v }; delete n[a.id]; return n; });
      onWijzig();
    }
  };

  // Overzicht bovenaan: hoe ver ben je?
  const totaal = adressen.length;
  const nAf = adressen.filter((a) => beeldVan(a) === "klaar").length;
  const nZonder = adressen.filter((a) => !a.telefoon.trim()).length;
  const nKaart = adressen.filter((a) => beeldVan(a) !== "klaar" && kaartjes(a).length > 0).length;
  const pct = totaal ? Math.round((nAf / totaal) * 100) : 0;
  const nBellen = adressen.filter((a) => beeldVan(a) === "bellen").length;
  const nLangs = adressen.filter((a) => beeldVan(a) === "deur").length;

  return (
    <div className="space-y-3">
      {/* Voortgang als werkproces (21-12-2026): zelfde stijl als Werkprocessen — donker paneel, oranje
          accent, drie genummerde stappen langs één lijn. Elke stap laat zien hoe ver hij is. */}
      <section className="mw-paneel relative isolate overflow-hidden rounded-3xl border border-white/10 p-4 text-white sm:p-6">
        <div className="pointer-events-none absolute -right-16 -top-24 -z-10 h-64 w-64 rounded-full bg-[radial-gradient(closest-side,rgba(240,138,36,0.35),transparent)]" />
        <div className="flex items-center gap-4">
          <div className="relative h-[76px] w-[76px] shrink-0">
            <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
              <defs><linearGradient id="sw-ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#4ade80" /><stop offset="1" stopColor="#16a34a" /></linearGradient></defs>
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="3.5" />
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="url(#sw-ring)" strokeWidth="3.5" strokeLinecap="round"
                strokeDasharray={`${Math.max(0.01, (pct / 100) * 97.4)} 97.4`} className="transition-[stroke-dasharray] duration-700" />
            </svg>
            <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
              <span className="text-lg font-extrabold">{pct}%</span>
              <span className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-white/50">klaar</span>
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold uppercase tracking-[.2em] text-orange-300">Werkproces · Saneren</div>
            <div className="mt-0.5 text-2xl font-extrabold leading-tight tracking-tight">
              {nAf}<span className="text-white/40"> / {totaal}</span> <span className="text-base font-bold text-white/80">afgesproken</span>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] font-bold">
              {nZonder > 0
                ? <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-red-200 ring-1 ring-red-400/30">{nZonder} zonder nummer</span>
                : <span className="rounded-full bg-green-500/15 px-2 py-0.5 text-green-200 ring-1 ring-green-400/30">Alle nummers compleet</span>}
              {nKaart > 0 && <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-amber-200 ring-1 ring-amber-300/30">{nKaart} kaartje{nKaart === 1 ? "" : "s"} in de bus</span>}
            </div>
          </div>
        </div>

        {/* De drie stappen, als proces: nummer → bellen → afgesproken. */}
        <ol className="relative mt-5 grid grid-cols-3 gap-2">
          <span className="pointer-events-none absolute left-[16.6%] right-[16.6%] top-5 h-0.5 rounded-full bg-white/10" />
          <span className="pointer-events-none absolute left-[16.6%] top-5 h-0.5 rounded-full bg-gradient-to-r from-orange-400 to-green-400 transition-all duration-700"
            style={{ width: `${66.8 * (pct / 100)}%` }} />
          {([
            { n: 1, titel: "Bellen", uitleg: "bij beschikbaar nummer", Icon: PhoneCall, tekst: `${nBellen} te bellen`, klaar: nBellen === 0 },
            { n: 2, titel: "Langsgaan", uitleg: "niet thuis? kaartje achterlaten", Icon: DoorOpen, tekst: `${nLangs} langsgaan`, klaar: nLangs === 0 },
            { n: 3, titel: "Afspreken", uitleg: "bevestigen in systeem", Icon: CalendarCheck2, tekst: `${nAf} / ${totaal}`, klaar: nAf === totaal && totaal > 0 },
          ]).map((st) => (
            <li key={st.n} className="relative flex flex-col items-center text-center">
              <span className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-full text-sm font-extrabold ring-4 ring-[#22110a] ${
                st.klaar ? "bg-gradient-to-br from-green-400 to-green-600 text-white" : "bg-gradient-to-br from-orange-400 to-orange-600 text-[#1f0f04]"}`}>
                {st.klaar ? <Check className="h-5 w-5" /> : st.n}
              </span>
              <span className="mt-2 inline-flex items-center gap-1 text-[13px] font-bold"><st.Icon className="h-3.5 w-3.5 text-orange-200" />{st.titel}</span>
              <span className="text-[11px] text-white/50">{st.uitleg}</span>
              <span className="mt-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-bold tabular-nums text-white/85">
                {st.tekst}
              </span>
            </li>
          ))}
        </ol>

        {pdfKnop && <div className="mt-4 flex justify-end border-t border-white/10 pt-3 [&_button]:border-white/15 [&_button]:bg-white/10 [&_button]:text-white [&_button:hover]:bg-white/20">{pdfKnop}</div>}
      </section>
      {/* Selecteren en in één keer afhandelen. Dezelfde balk als bij Brieven & Routes, zodat je niet
          per pagina hoeft te leren hoe selecteren werkt. */}
      {lijst.length > 0 && (
        <div className={`flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
          gekozen.length > 0 ? "border-brand-200 bg-brand-50" : "border-ink-200 bg-white"}`}>
          <button type="button" onClick={kiesAlles}
            className={`inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm font-semibold transition-colors ${
              allesAan ? "bg-brand-600 text-white" : "text-ink-700 hover:bg-ink-100"}`}>
            {allesAan ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4 text-ink-400" />}
            {allesAan ? "Alles deselecteren" : "Alles selecteren"}
          </button>

          {gekozen.length > 0 ? (
            <>
              <span className="inline-flex items-center rounded-full bg-white px-2.5 py-1 text-xs font-bold text-brand-800 ring-1 ring-brand-200">
                {gekozen.length} geselecteerd
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button type="button" disabled={bulkBezig} onClick={() => void bulk(() => ({ belstatus: "akkoord" }))}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-green-700 disabled:opacity-50">
                  {bulkBezig ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Afgesproken
                </button>
                <button type="button" disabled={bulkBezig}
                  onClick={() => void bulk((a) => kaartjeErbij(a))}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-600 disabled:opacity-50">
                  <Mail className="h-3.5 w-3.5" /> Kaartje in de bus
                </button>
              </div>
              <button type="button" onClick={() => setSel(new Set())} className="ml-auto rounded-lg px-2 py-1.5 text-xs font-medium text-ink-400 hover:text-ink-700">Wis selectie</button>
            </>
          ) : (
            <span className="text-xs text-ink-500">Vink adressen aan om ze in één keer af te handelen.</span>
          )}
        </div>
      )}

      {lijst.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-300 bg-white p-10 text-center">
          <MapPin className="mx-auto h-8 w-8 text-ink-300" />
          <p className="mt-2 text-sm text-ink-500">
            {q ? `Niets gevonden voor "${zoek}".`
              : beeld === "open" ? "Niets meer open — alles is afgesproken."
              : beeld === "afgesproken" ? "Nog niets afgesproken."
              : "Nog geen adressen ingelezen."}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {lijst.map((a) => {
            const b = beeldVan(a);
            const k = clusterVan(a);
            const w = waardeVan(a);
            const mist = !w.telefoon.trim();
            const st = bewaard[a.id];
            // De groep bepaalt de dag; heeft die er nog geen, dan staat de dag van het dossier er als
            // voorstel, met erbij dat hij nog niet vaststaat.
            const dag = k?.definitieve_datum || uitvoering;
            const bezigNu = bezig === a.id;
            return (
              // Een tik op de regel selecteert hem. Dat vakje links is op een telefoon vier bij vier
              // millimeter; ernaast tikken deed niets. De knoppen houden hun eigen werking — daar
              // wordt de tik tegengehouden, anders zou "Route" het adres ook aanvinken.
              <div key={a.id} onClick={() => kies(a.id)} role="button" tabIndex={0} aria-pressed={sel.has(a.id)}
                onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === " " || e.key === "Enter")) { e.preventDefault(); kies(a.id); } }}
                className={`cursor-pointer overflow-hidden rounded-2xl border-2 shadow-sm transition-colors ${b === "klaar" ? "bg-green-50" : "bg-white"} ${
                sel.has(a.id) ? "border-brand-400 ring-2 ring-brand-200"
                  : b === "klaar" ? "border-green-500" : kaartjes(a).length ? "border-amber-300" : "border-ink-200"}`}>
                {/* Kop van de kaart: een huisje met het nummer, in de kleur van hoe het ervoor staat. */}
                <div className={`flex items-center gap-3 px-4 py-3 ${b === "klaar" ? "bg-green-100" : kaartjes(a).length ? "bg-amber-50/70" : "bg-ink-50/70"}`}>
                  <input type="checkbox" checked={sel.has(a.id)} onChange={() => kies(a.id)} onClick={(e) => e.stopPropagation()}
                    aria-label={`${adresTekst(a)} selecteren`} className="h-4 w-4 shrink-0 accent-brand-600" />
                  <div className={`flex h-12 min-w-12 shrink-0 flex-col items-center justify-center rounded-xl px-2 text-white shadow-sm ${
                    b === "klaar" ? "bg-green-600" : kaartjes(a).length ? "bg-amber-500" : "bg-ink-700"}`}>
                    <Home className="h-3.5 w-3.5 opacity-80" />
                    <span className="text-sm font-extrabold leading-none">{`${a.huisnummer}${a.toevoeging}`}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-base font-bold text-ink-900">{adresTekst(a)}</div>
                    <div className="truncate text-xs text-ink-500">{[a.postcode, a.plaats, k?.toegewezen_aan ? naamVan(k.toegewezen_aan) : null].filter(Boolean).join(" · ")}</div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${
                    b === "klaar" ? "bg-green-600 text-white" : kaartjes(a).length ? "bg-amber-100 text-amber-800" : "bg-white text-ink-600 ring-1 ring-ink-200"}`}>
                    {b === "klaar" ? "✓ Afgesproken" : kaartjes(a).length ? (kaartjes(a).length === 1 ? "1 kaartje" : `${kaartjes(a).length} kaartjes`) : "Open"}
                  </span>
                </div>

                <div className="space-y-3 p-4">
                {/* De gegevens van de bewoner: direct hier invullen, je hoeft nergens anders heen. */}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" onClick={(e) => e.stopPropagation()}>
                  <label className="order-2 min-w-0 sm:order-1">
                    <span className="mb-0.5 block text-[11px] font-semibold text-ink-500">Naam <span className="font-normal text-ink-400">(niet verplicht)</span></span>
                    <input value={w.bewoner} placeholder="Naam bewoner" onChange={(e) => setInvoer((v) => ({ ...v, [a.id]: { ...w, bewoner: e.target.value } }))} onBlur={() => void bewaarVelden(a)}
                      className="w-full min-w-0 rounded-xl border border-ink-200 px-3 py-2.5 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100" />
                  </label>
                  <label className="order-1 col-span-2 min-w-0 sm:order-2 sm:col-span-1">
                    <span className={`mb-0.5 block text-[11px] font-semibold ${mist ? "text-red-600" : "text-ink-500"}`}>Telefoonnummer <span className="font-normal">(verplicht)</span></span>
                    <div className="flex gap-1.5">
                      <input value={w.telefoon} type="tel" inputMode="tel" placeholder="06 12 34 56 78" aria-invalid={mist}
                        onChange={(e) => setInvoer((v) => ({ ...v, [a.id]: { ...w, telefoon: e.target.value } }))} onBlur={() => void bewaarVelden(a)}
                        className={`w-full min-w-0 rounded-xl border px-3 py-2.5 font-mono text-sm outline-none focus:ring-2 ${mist ? "border-red-300 bg-red-50/40 focus:border-red-400 focus:ring-red-100" : "border-ink-200 focus:border-brand-400 focus:ring-brand-100"}`} />
                      {!mist && a.telefoon.trim() && (
                        <a href={`tel:${a.telefoon}`} title="Bellen" aria-label={`${adresTekst(a)} bellen`}
                          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-green-600 px-3 text-sm font-bold text-white hover:bg-green-700">
                          <PhoneCall className="h-4 w-4" /> Bel
                        </a>
                      )}
                    </div>
                  </label>
                  <label className="order-3 min-w-0">
                    <span className="mb-0.5 block text-[11px] font-semibold text-ink-500">Opmerking</span>
                    <input value={w.opmerking} placeholder="Bijv. hond aanwezig" onChange={(e) => setInvoer((v) => ({ ...v, [a.id]: { ...w, opmerking: e.target.value } }))} onBlur={() => void bewaarVelden(a)}
                      className="w-full min-w-0 rounded-xl border border-ink-200 px-3 py-2.5 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100" />
                  </label>
                </div>
                {st && (
                  <div className={`text-xs font-semibold ${st === "fout" ? "text-red-600" : st === "ok" ? "text-green-700" : "text-ink-400"}`}>
                    {st === "bezig" ? "Bewaren…" : st === "ok" ? "✓ Bewaard" : "Bewaren is niet gelukt — probeer het opnieuw."}
                  </div>
                )}

                {dag && (
                  <div className="inline-flex flex-wrap items-center gap-1.5 rounded-lg bg-ink-50 px-2.5 py-1.5 text-xs text-ink-600">
                    <CalendarCheck2 className="h-3.5 w-3.5 shrink-0 text-ink-400" />
                    <span>Hele portiek thuis op <span className="font-bold text-ink-900">{dagKort(dag)}</span>, {starttijd || "08:00"}–16:00</span>
                    {!k?.definitieve_datum && <span className="text-ink-400">(nog niet definitief)</span>}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  {b !== "klaar" && (
                    <>
                      {/* De dag staat óp de knop. Je drukt hem in terwijl je met de bewoner praat, en
                          dan moet er geen twijfel zijn waar hij ja tegen zegt. */}
                      <button type="button" disabled={bezigNu} onClick={() => void zet(a, { belstatus: "akkoord" })}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-green-600 px-3.5 py-2.5 text-sm font-bold text-white hover:bg-green-700 disabled:opacity-50">
                        {bezigNu ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                        Afgesproken{dag ? ` · ${dagKort(dag)}` : ""}
                      </button>

                      {/* Een keuze die je aan en uit zet. Hij verdween eerst zodra je hem aantikte, en
                          dan kon je een vergissing niet meer terugdraaien — terwijl je juist met een
                          telefoon in je hand op een galerij staat. */}
                      {/* Kaartje in de bus: elke tik is één kaartje erbij (er kunnen er meerdere in gaan).
                          Per ongeluk getikt? Met het minnetje haal je het laatste kaartje weer weg. */}
                      {b === "deur" && (
                        <span className="inline-flex items-stretch overflow-hidden rounded-xl ring-1 ring-amber-300">
                          <button type="button" disabled={bezigNu} onClick={() => void zet(a, kaartjeErbij(a))}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 ${
                              kaartjes(a).length ? "bg-amber-500 text-white hover:bg-amber-600" : "bg-white text-ink-700 hover:bg-amber-50"}`}>
                            <Mail className="h-4 w-4" /> {kaartjes(a).length ? `Nog een kaartje (${kaartjes(a).length})` : "Kaartje in de bus"}
                          </button>
                          {kaartjes(a).length > 0 && (
                            <button type="button" disabled={bezigNu} onClick={() => void zet(a, kaartjeEraf(a))} title="Laatste kaartje weghalen" aria-label="Laatste kaartje weghalen"
                              className="border-l border-amber-300 bg-white px-3 text-base font-bold text-amber-700 hover:bg-amber-50 disabled:opacity-50">−</button>
                          )}
                        </span>
                      )}

                    </>
                  )}

                  {b === "klaar" && (
                    <button type="button" disabled={bezigNu} onClick={() => void zet(a, { belstatus: "" })}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-ink-500 ring-1 ring-ink-200 hover:bg-ink-50 disabled:opacity-50">
                      Toch niet — terugzetten
                    </button>
                  )}

                  {/* Eén bewoner die niet kan, en de dag is voor iedereen van de baan. Dit is de knop
                      die je op dat moment nodig hebt: je staat aan die ene deur of hebt die ene aan
                      de lijn, en van daaruit zet je de hele groep in één keer terug. */}
                  {k && dag && b !== "klaar" && (
                    <button type="button" onClick={() => { setNieuweDag({ clusterId: k.id, datum: "" }); setDagFout(""); }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2.5 text-sm font-semibold text-red-600 ring-1 ring-red-200 hover:bg-red-50">
                      <CalendarX className="h-4 w-4" /> Kan niet op die dag
                    </button>
                  )}

                  {/* Uit de lijst halen staat rechtsonder, los van de knoppen die je de hele dag
                      gebruikt. Er komt eerst een vraag overheen — zie onderaan dit bestand. */}
                  <button type="button" onClick={() => setTeVerwijderen(a)}
                    title="Adres uit de lijst halen" aria-label={`${adresTekst(a)} uit de lijst halen`}
                    className="ml-auto inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-300 hover:bg-red-50 hover:text-red-600">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {/* Wat er gaat gebeuren staat er voluit, want dit raakt niet alleen dit adres maar
                    iedereen in het portiek. Je leest het voor je op de knop drukt. */}
                {k && nieuweDag?.clusterId === k.id && (
                  <div className="mt-3 rounded-xl border border-red-200 bg-red-50/60 p-3" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-ink-900">Nieuwe dag voor het hele portiek</div>
                        <p className="mt-0.5 text-xs text-ink-600">
                          {dagKort(dag)} gaat niet door. Alle {inGroep(k.id).length} adressen van {k.naam || "deze groep"} gaan
                          terug naar ‘nog af te spreken’ en moeten opnieuw benaderd worden.
                          <span className="font-semibold text-ink-800"> De telefoonnummers die je al hebt blijven staan</span> —
                          je hoeft dus niet opnieuw langs de deur voor een nummer.
                        </p>
                      </div>
                      <button type="button" onClick={() => setNieuweDag(null)} aria-label="Sluiten"
                        className="shrink-0 rounded-lg p-1 text-ink-400 hover:bg-white hover:text-ink-700"><X className="h-4 w-4" /></button>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {/* De datumkiezer van het dashboard, niet die van de browser. Die laatste ziet er
                          op elk apparaat anders uit — en op een telefoon totaal anders dan hier. */}
                      <div className="w-48">
                        <DatumKiezer value={nieuweDag.datum} onChange={(iso) => setNieuweDag({ clusterId: k.id, datum: iso })} placeholder="Kies de nieuwe dag" />
                      </div>
                      <button type="button" disabled={!nieuweDag.datum || dagBezig} onClick={() => void startNieuweDag()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50">
                        {dagBezig ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarX className="h-4 w-4" />}
                        Alles opnieuw met deze dag
                      </button>
                    </div>
                    {dagFout && <p className="mt-2 text-xs font-semibold text-red-700">{dagFout}</p>}
                  </div>
                )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Wat je kwijtraakt staat erin: het adres, en of er al een telefoonnummer of een afspraak bij
          stond. Dat is precies het verschil tussen "een dubbele regel weghalen" en "het werk van een
          middag weggooien". */}
      <Bevestig
        open={!!teVerwijderen}
        titel="Adres uit de lijst halen?"
        tekst={teVerwijderen
          ? `${adresTekst(teVerwijderen)} verdwijnt uit dit dossier.${
              teVerwijderen.telefoon.trim() ? ` Let op: het telefoonnummer ${teVerwijderen.telefoon} gaat mee uit beeld.` : ""}${
              teVerwijderen.belstatus === "akkoord" ? " Bij dit adres stond al een afspraak." : ""} De regel blijft in de database staan, dus terugzetten kan later nog.`
          : ""}
        bevestigLabel="Ja, eruit halen"
        bevestigTone="rood"
        onBevestig={() => {
          const a = teVerwijderen;
          setTeVerwijderen(null);
          if (a) void zet(a, { verwijderd: 1 });
        }}
        onAnnuleer={() => setTeVerwijderen(null)}
      />
    </div>
  );
}
