import { PaginaIcoon } from "./PaginaIcoon";
import { useCallback, useEffect, useMemo, useState } from "react";
import { kanUitvoeren } from "../lib/toewijzing";
import {
  Check, ArrowLeft, ListPlus, Home, FileCheck2,
  Loader2, AlertTriangle, ChevronRight, MessageSquarePlus, History,
  Settings, Trash2, Download, Phone, CalendarCheck2,
} from "lucide-react";
import { checklistVanDossier, downloadDossierChecklist, logboekVanDossier, schrijfLog } from "../lib/dossierChecklist";
import { useApp } from "../store/AppContext";
import { SaneerWerklijst, WerklijstZeef, type Beeld } from "./SaneerWerklijst";
import { SaneerImport } from "./SaneerImport";
import { SaneerVerdelen, SaneerClusterWerk } from "./SaneerCluster";
import { haalDossier, bewaarDossier, verwijderDossier, speelruimteTot, STATUS_INFO, type Dossier, type DossierDetail } from "../lib/saneerflow";
import {
  haalFlowAdressen, haalTaken, rondDossierAf, wijzigFlowAdres,
  type FlowAdres, type Taak,
} from "../lib/saneerflowWerk";

// Saneren — één dossier, stap voor stap.
// ─────────────────────────────────────────────────────────────────────────────
// Dezelfde opbouw als bij bodemonderzoek: één ding per scherm, niets op slot. Maar de stappen zijn
// wezenlijk anders, want hier gaat het niet om losse afspraken maar om één datum die voor een hele
// groep moet gelden. Vandaar de stap "Bellen" (adressen waar al een nummer van bekend is hoeven niet
// langs) en de stap "Poster" (die moet binnen twee weken na de afspraak in het gebouw hangen).

// Wat er náást de werklijst nog te doen is. Dit zijn geen stappen meer maar zijpaden: dingen die
// je één keer per dossier doet, aan een bureau. Het werk zelf — de adressen — is de pagina.
//
// Er stond hier eerst een stappenbalk van zes blokken met een tabbalk erboven en een kop eronder.
// Vier regels beeldscherm voordat je één adres zag, en op een telefoon was dat de halve pagina. En
// erger: "Langs de deur" en "Bellen" waren aparte stappen, terwijl het hetzelfde adres is — vul je
// aan de deur een nummer in, dan schoof het onder je handen naar een andere pagina.
type StapKey = "inlezen" | "verdelen" | "afronden" | "instellingen";

const EXTRAS: { key: StapKey; titel: string; Icon: typeof ListPlus }[] = [
  { key: "inlezen",  titel: "Inlezen",  Icon: ListPlus },
  { key: "verdelen", titel: "Adressen", Icon: Home },
  { key: "afronden", titel: "Afronden", Icon: FileCheck2 },
  { key: "instellingen", titel: "Wijzigen", Icon: Settings },
];
const knop = "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors";
const knop2 = knop;
const KLEUR: Record<string, string> = {
  green: "bg-green-100 text-green-800", amber: "bg-amber-100 text-amber-800",
  red: "bg-red-100 text-red-800", slate: "bg-ink-100 text-ink-600", brand: "bg-brand-100 text-brand-800",
};
// Een lege stap: vertel wat er moet gebeuren en zet de knop ernaartoe klaar. Een grijze regel tekst
// laat iemand raden of er iets stuk is.
function Leeg({ Icon, titel, tekst, knop, onKlik }: {
  Icon: typeof ListPlus; titel: string; tekst: string; knop?: string; onKlik?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-ink-300 bg-white px-6 py-12 text-center">
      <span className="mx-auto inline-flex rounded-full bg-brand-50 p-4 text-brand-500"><Icon className="h-7 w-7" /></span>
      <h4 className="mt-3 text-base font-bold text-ink-900">{titel}</h4>
      <p className="mx-auto mt-1 max-w-md text-sm text-ink-500">{tekst}</p>
      {knop && onKlik && (
        <button type="button" onClick={onKlik} className={`${knop2} mt-4 bg-brand-600 text-white hover:bg-brand-700`}>
          {knop} <ChevronRight className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

const dagNL = (iso: string) => {
  if (!iso || iso === "—") return "";
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso
    : d.toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
};
const kortNL = (iso: string) => (iso ? iso.slice(0, 10).split("-").reverse().map(Number).join("-") : "");

export function SaneerFlow({ pd, onTerug }: { pd: string; onTerug: () => void }) {
  const { users, currentUser } = useApp();
  const [detail, setDetail] = useState<DossierDetail | null>(null);
  const [adressen, setAdressen] = useState<FlowAdres[]>([]);
  const [taken, setTaken] = useState<Taak[]>([]);
  const [laden, setLaden] = useState(true);
  const [cluster, setCluster] = useState<string | null>(null);
  const [stap, setStap] = useState<StapKey | null>(null);
  // De zeef staat in de kop maar hoort bij de lijst, dus de stand ervan woont hier — dan blijft hij
  // ook staan als je even een zijpad in duikt en terugkomt.
  const [beeld, setBeeld] = useState<Beeld>("open");
  const [zoek, setZoek] = useState("");

  const isLeiding = currentUser?.rol === "eigenaar" || currentUser?.rol === "beheer" || currentUser?.rol === "hr";
  const veldwerkers = useMemo(() => users.filter(kanUitvoeren), [users]);
  const naamVan = useCallback((id?: string | null) => users.find((u) => u.id === id)?.naam ?? "—", [users]);

  const laad = useCallback(async () => {
    const [d, a, t] = await Promise.all([haalDossier(pd), haalFlowAdressen(pd), haalTaken(pd)]);
    setDetail(d); setAdressen(a.adressen); setTaken(t);
    setLaden(false);
  }, [pd]);
  useEffect(() => { void laad(); }, [laad]);

  // Gegevens van een checklist naar de adressen van dit dossier: alleen lege namen/telefoons aanvullen,
  // nooit iets overschrijven. Huisnummers die niet in het dossier staan, melden we.

  const clusters = detail?.clusters ?? [];
  const verdeeld = clusters.filter((k) => k.toegewezen_aan).length;

  // Wanneer is een stap af? Puur informatief — je mag altijd overal heen.
  const af: Record<StapKey, boolean> = {
    inlezen: adressen.length > 0,
    verdelen: clusters.length > 0 && verdeeld === clusters.length,
    afronden: detail?.dossier.status === "afgerond" || detail?.dossier.status === "afgeboekt",
    instellingen: false,
  };

  // Geen stap is het gewone geval: dan zie je de werklijst. Een zijpad kies je bewust, en met de
  // kruisknop ben je zo weer terug bij de adressen.
  const actief = stap;


  if (laden) return <div className="flex items-center justify-center gap-2 py-20 text-sm text-ink-400"><Loader2 className="h-4 w-4 animate-spin" /> Bezig met ophalen…</div>;
  if (!detail) return (
    <div className="space-y-3">
      <button type="button" onClick={onTerug} className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700"><ArrowLeft className="h-4 w-4" /> Terug</button>
      <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">Dit dossier is niet (meer) beschikbaar.</p>
    </div>
  );

  const dossier = detail.dossier;

  // Een medewerker die geen leiding is, hoort niet in de beheerstappen maar meteen bij zijn groepen.
  if (!isLeiding) {
    const mijn = clusters.filter((k) => k.toegewezen_aan);
    if (cluster) return <SaneerClusterWerk clusterId={cluster} onTerug={() => { setCluster(null); void laad(); }} />;
    return (
      <div className="space-y-4">
        <button type="button" onClick={onTerug} className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700"><ArrowLeft className="h-4 w-4" /> Alle dossiers</button>
        <div className="flex items-start gap-3">
          <PaginaIcoon />
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-ink-900">{dossier.gebouw || dossier.omschrijving || "Sanering"}</h2>
          <p className="text-sm text-ink-500">{[dossier.opdrachtgever, dossier.regio].filter(Boolean).join(" · ")}</p>
        </div>
        </div>
        {mijn.length === 0 ? (
          <p className="rounded-xl bg-ink-50 px-4 py-3 text-sm text-ink-600">Er is nog geen groep aan jou toegewezen.</p>
        ) : mijn.map((k) => (
          <button key={k.id} type="button" onClick={() => setCluster(k.id)}
            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-ink-200 bg-white px-4 py-4 text-left hover:bg-ink-50">
            <span className="min-w-0">
              <span className="block truncate font-semibold text-ink-900">{k.naam || k.postcode}</span>
              <span className="block text-xs text-ink-500">{k.adressen} adressen{k.definitieve_datum ? ` · ${kortNL(k.definitieve_datum)}` : " · nog geen datum"}</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-ink-400" />
          </button>
        ))}
      </div>
    );
  }

  // Staat er een groep open, dan is dat het scherm. Geen stappenbalk en geen dossierkop erboven: aan
  // de deur wil je het adres meteen zien, niet na 450 pixels scrollen.
  if (cluster) return <SaneerClusterWerk clusterId={cluster} onTerug={() => { setCluster(null); void laad(); }} />;

  return (
    // De scrollende kolom heeft zelf p-4 (md:p-6). Die trekken we hier één keer weg, zodat de kop
    // aan de bovenkant van die kolom begint en niets meer hoeft te compenseren. De inhoud eronder
    // krijgt de ruimte gewoon terug.
    //
    // Waarom niet met een negatieve marge óp de kop zelf, zoals eerst: een vastgezet element met een
    // negatieve marge in een scrollende kolom mét padding gaat op twee plekken tegelijk rekenen — in
    // rust staat hij ergens anders dan wanneer hij blijft plakken. Dat was het gat.
    <div className="-mx-4 -mt-4 md:-mx-6 md:-mt-6">
      {/* De kop blijft staan als je scrollt. Dit is een dossier waar je heen en weer in springt —
          van de bellijst naar een groep en terug — en dan wil je niet steeds omhoog moeten.

          Let op de maten: de pagina eromheen heeft p-4, en vanaf md p-6. De kop trekt zichzelf met
          negatieve marges precies zo ver op, anders blijft er een strook paginarand over waar de
          inhoud doorheen scrollt. Die stond op -mt-4 terwijl een laptop 24 px ruimte heeft; die
          8 px was het gat. De achtergrond is bovendien dekkend — met bg-white/95 en een waas zie je
          de kaarten er gewoon doorheen komen. */}
      {/* Kop en zeef zijn één blok dat blijft staan. Stonden ze los, dan schoof de zeef bij het
          scrollen onder de kop door en zag je hem half — dat was precies wat er niet klopte.

          De titel, de regel eronder en de zijpaden hangen alle drie aan hetzelfde raster: de
          terugpijl links, en daarnaast één kolom. Zo staat het PD-nummer altijd exact onder het
          gebouw, ook als de naam lang is of de knop van maat verandert. */}
      {/* De witte strook loopt door tot boven de kop. De pagina zit in een scrollende kolom met eigen
          padding, en hoe die padding en een vastgezette kop op elkaar uitkomen verschilt per browser
          — dat gaf een grijs randje tussen de Saneren-balk en deze kop. Dit dekt die strook af, in
          rust én tijdens het scrollen, zonder van die maten afhankelijk te zijn. */}
      <div className="sticky top-0 z-20 space-y-3 border-b border-ink-200 bg-white px-4 pb-3 pt-4 shadow-sm before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-10 before:bg-white md:px-6 md:pt-6">
        <div className="flex items-start gap-2">
          <button type="button" onClick={onTerug} title="Terug naar alle saneringen" aria-label="Terug naar alle saneringen"
            className="-ml-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-400 hover:bg-ink-100 hover:text-ink-800">
            <ArrowLeft className="h-5 w-5" />
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              {/* De plek staat groot, het PD-nummer klein eronder. Je herkent een klus aan het
                  gebouw, niet aan elf cijfers — die heb je pas nodig als je gaat afboeken. */}
              <h2 className="min-w-0 truncate text-xl font-bold leading-7 text-ink-900">{dossier.gebouw || dossier.omschrijving || "Sanering"}</h2>
              <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${KLEUR[STATUS_INFO[dossier.status]?.kleur ?? "slate"]}`}>
                {STATUS_INFO[dossier.status]?.label}
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-ink-500">
              {[dossier.opdrachtgever, dossier.regio, dossier.uitvoering_van ? `uitvoering ${kortNL(dossier.uitvoering_van)}` : ""].filter(Boolean).join(" · ")}
            </p>
          </div>

        </div>

        {/* De onderdelen van een dossier als grote, duidelijke knoppen met tekst (21-12-2026): ook wie
            minder handig is met telefoon of computer ziet meteen waar hij moet tikken. */}
        <div className={`grid gap-1.5 ${isLeiding ? "grid-cols-5" : "grid-cols-4"}`}>
          {([{ key: null, titel: "Afspraken", Icon: CalendarCheck2 }, ...EXTRAS.filter((x) => x.key !== "instellingen" || isLeiding)] as { key: StapKey | null; titel: string; Icon: typeof ListPlus }[]).map((x) => {
            const aan = actief === x.key;
            return (
              <button key={x.titel} type="button" onClick={() => { setStap(x.key); setCluster(null); }} aria-pressed={aan}
                className={`relative flex flex-col items-center justify-center gap-1 rounded-xl border-2 px-1 py-2 text-xs font-bold transition-colors sm:flex-row sm:gap-2 sm:py-2.5 sm:text-sm ${
                  aan ? "border-brand-600 bg-brand-600 text-white" : "border-ink-200 bg-white text-ink-700 hover:border-brand-300 hover:bg-brand-50"}`}>
                <x.Icon className="h-5 w-5 shrink-0" />
                <span className="truncate">{x.titel}</span>
                {x.key && af[x.key] && !aan && <Check className="absolute right-1 top-1 h-3.5 w-3.5 text-green-600" />}
              </button>
            );
          })}
        </div>

        {/* De zeef hoort bij de kop: hij blijft staan terwijl je door 52 adressen scrollt. */}
        {!actief && adressen.length > 0 && (
          <WerklijstZeef adressen={adressen} beeld={beeld} setBeeld={setBeeld} zoek={zoek} setZoek={setZoek} />
        )}
      </div>

      {/* Wat lucht tussen de kop en het eerste adres. Zonder die ruimte plakt de eerste kaart tegen
          de balk aan en lijkt hij erbij te horen. */}
      <div className="space-y-4 p-4 pt-7 md:p-6 md:pt-9">
      {/* Zonder zijpad zie je waar je voor komt: de adressen. */}
      {!actief && (
        adressen.length === 0
          ? <Leeg Icon={ListPlus} titel="Nog geen adressen"
              tekst="Lees eerst het adressenbestand van de opdrachtgever in. De app haalt daar de adressen en de telefoonnummers uit, en zet de rest apart zodat je weet waar je langs moet."
              knop="Bestand inlezen" onKlik={() => setStap("inlezen")} />
          : <SaneerWerklijst adressen={adressen} clusters={clusters} naamVan={naamVan} onWijzig={() => void laad()} beeld={beeld} setBeeld={setBeeld} zoek={zoek} uitvoering={dossier.uitvoering_van} starttijd={dossier.starttijd} />
      )}

      {/* Na het toevoegen meteen door naar Adressen: daar staat het overzicht om namen en nummers aan te vullen. */}
      {actief === "inlezen" && <SaneerImport dossier={dossier} aantalNu={adressen.length} bestaandeAdressen={adressen} onKlaar={() => { void laad(); setStap("verdelen"); }} />}

      {actief === "verdelen" && (
        adressen.length === 0
          ? <Leeg Icon={ListPlus} titel="Nog geen adressen" tekst="Lees eerst het bestand van de opdrachtgever in bij stap 1. Daarna maakt de app hier vanzelf groepen op postcode." knop="Naar Inlezen" onKlik={() => setStap("inlezen")} />
          : <>
              <AdressenInvullen dossier={dossier} adressen={adressen} clusters={clusters} naamVan={naamVan} onWijzig={() => void laad()} />
              <SaneerVerdelen dossier={dossier} adressen={adressen} clusters={clusters} veldwerkers={veldwerkers} naamVan={naamVan} onWijzig={() => void laad()} />
            </>
      )}


      {actief === "afronden" && <Afronden dossier={dossier} clusters={clusters} adressen={adressen} taken={taken} naamVan={naamVan} onWijzig={() => void laad()} />}

      {actief === "instellingen" && isLeiding && (
        <DossierWijzigen dossier={dossier} onOpgeslagen={() => { setStap(null); void laad(); }} onVerwijderd={onTerug} />
      )}

      </div>
    </div>
  );
}


// ── Adressen: per adres een naam (mag leeg) en een telefoonnummer (verplicht) ──
// Na het inlezen van de checklist staan hier alle adressen onder elkaar, bv. 24A, 24B en 24C. Wat je
// invult wordt bij het verlaten van het vak opgeslagen en komt op het checklistformulier.
function AdressenInvullen({ dossier, adressen, clusters, naamVan, onWijzig }: {
  dossier: Dossier; adressen: FlowAdres[]; clusters: DossierDetail["clusters"]; naamVan: (id?: string | null) => string; onWijzig: () => void;
}) {
  const app = useApp();
  const { saneerChecklists, currentUser } = app;
  const [invoer, setInvoer] = useState<Record<string, { bewoner: string; telefoon: string; opmerking: string }>>({});
  const [status, setStatus] = useState<Record<string, "bezig" | "ok" | "fout">>({});
  const [pdfBezig, setPdfBezig] = useState(false);
  const [fout, setFout] = useState("");
  const nr = (s: string) => parseInt(s.replace(/\D/g, ""), 10) || 0;
  const lijst = useMemo(() => [...adressen].sort((a, b) => a.postcode.localeCompare(b.postcode) || a.straat.localeCompare(b.straat) || nr(a.huisnummer) - nr(b.huisnummer) || a.toevoeging.localeCompare(b.toevoeging)), [adressen]);
  const schoneOpm = (o: string) => (/^wijk:/i.test(o) ? "" : o);
  const waarde = (a: FlowAdres) => invoer[a.id] ?? { bewoner: a.bewoner, telefoon: a.telefoon, opmerking: schoneOpm(a.opmerking ?? "") };
  const zonder = lijst.filter((a) => !waarde(a).telefoon.trim()).length;

  const bewaar = async (a: FlowAdres) => {
    const w = waarde(a);
    const patch: Partial<FlowAdres> = {};
    if (w.bewoner.trim() !== a.bewoner) patch.bewoner = w.bewoner.trim();
    if (w.telefoon.trim() !== a.telefoon) patch.telefoon = w.telefoon.trim();
    if (w.opmerking.trim() !== schoneOpm(a.opmerking ?? "")) patch.opmerking = w.opmerking.trim();
    if (!Object.keys(patch).length) return;
    setStatus((s) => ({ ...s, [a.id]: "bezig" }));
    const r = await wijzigFlowAdres(a.id, patch);
    setStatus((s) => ({ ...s, [a.id]: r.ok ? "ok" : "fout" }));
    if (r.ok) {
      // Een opmerking komt ook in het logboek van het dossier (te zien bij Wijzigen).
      if (patch.opmerking) schrijfLog(app, dossier.pd_nummer, { soort: "opmerking", door: currentUser?.naam, tekst: `${a.straat} ${a.huisnummer}${a.toevoeging}: ${patch.opmerking}` });
      onWijzig();
    } else setFout(r.fout ?? "Opslaan is niet gelukt.");
  };
  const veld = "w-full min-w-0 rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2";

  return (
    <div className="overflow-hidden rounded-2xl border border-ink-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 px-4 py-3">
        <div className="min-w-0">
          <h4 className="flex items-center gap-2 text-sm font-bold text-ink-900"><Home className="h-4 w-4 text-brand-600" /> Adressenlijst</h4>
          <p className="text-xs text-ink-500">
            {lijst.length} adressen · naam en opmerking mogen leeg blijven, een telefoonnummer is verplicht
            {zonder > 0 ? <> · <b className="text-red-600">nog {zonder} zonder nummer</b></> : <> · <b className="text-green-700">alles compleet</b></>}
          </p>
        </div>
        <button type="button" disabled={pdfBezig}
          onClick={async () => { setPdfBezig(true); setFout(""); try { await downloadDossierChecklist({ dossier, adressen, clusters, checklist: checklistVanDossier(saneerChecklists, dossier.pd_nummer), naamVan }); } catch (e) { setFout(e instanceof Error ? e.message : "Het formulier kon niet worden gemaakt."); } finally { setPdfBezig(false); } }}
          className={`${knop} border border-red-200 px-3 py-1.5 text-xs text-red-700 hover:bg-red-50 disabled:opacity-60`}>
          {pdfBezig ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Formulier (PDF)
        </button>
      </div>
      <div className="divide-y divide-ink-100">
        {lijst.map((a) => {
          const w = waarde(a);
          const mist = !w.telefoon.trim();
          const st = status[a.id];
          return (
            <div key={a.id} className="grid grid-cols-1 items-center gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_24px]">
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-ink-900">{`${a.straat} ${a.huisnummer}${a.toevoeging}`.replace(/\s+/g, " ").trim()}</div>
                <div className="truncate text-xs text-ink-500">{[a.postcode, a.plaats].filter(Boolean).join(" ")}</div>
              </div>
              <label className="min-w-0">
                <span className="mb-0.5 block text-[11px] font-semibold text-ink-500 sm:hidden">Naam (niet verplicht)</span>
                <input value={w.bewoner} placeholder="Naam (niet verplicht)" onChange={(e) => setInvoer((v) => ({ ...v, [a.id]: { ...w, bewoner: e.target.value } }))} onBlur={() => void bewaar(a)}
                  className={`${veld} border-ink-200 focus:border-brand-400 focus:ring-brand-100`} />
              </label>
              <label className="min-w-0">
                <span className="mb-0.5 block text-[11px] font-semibold text-ink-500 sm:hidden">Telefoonnummer (verplicht)</span>
                <div className="relative">
                  <Phone className={`pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${mist ? "text-red-400" : "text-ink-400"}`} />
                  <input value={w.telefoon} type="tel" inputMode="tel" placeholder="Telefoonnummer *" onChange={(e) => setInvoer((v) => ({ ...v, [a.id]: { ...w, telefoon: e.target.value } }))} onBlur={() => void bewaar(a)}
                    aria-invalid={mist}
                    className={`${veld} pl-8 ${mist ? "border-red-300 bg-red-50/40 focus:border-red-400 focus:ring-red-100" : "border-ink-200 focus:border-brand-400 focus:ring-brand-100"}`} />
                </div>
                {mist && <span className="mt-0.5 block text-[11px] font-semibold text-red-600">Verplicht</span>}
              </label>
              <label className="min-w-0">
                <span className="mb-0.5 block text-[11px] font-semibold text-ink-500 sm:hidden">Opmerking</span>
                <input value={w.opmerking} placeholder="Opmerking" onChange={(e) => setInvoer((v) => ({ ...v, [a.id]: { ...w, opmerking: e.target.value } }))} onBlur={() => void bewaar(a)}
                  className={`${veld} border-ink-200 focus:border-brand-400 focus:ring-brand-100`} />
              </label>
              <span className="hidden justify-center sm:flex">
                {st === "bezig" ? <Loader2 className="h-4 w-4 animate-spin text-ink-400" /> : st === "ok" ? <Check className="h-4 w-4 text-green-600" /> : st === "fout" ? <AlertTriangle className="h-4 w-4 text-red-500" /> : null}
              </span>
            </div>
          );
        })}
      </div>
      {fout && <p className="border-t border-ink-100 bg-red-50 px-4 py-2.5 text-sm text-red-700">{fout}</p>}
    </div>
  );
}

// ── Wijzigen: straatnaam en uitvoeringsdatum aanpassen, of de hele sanering verwijderen ──
function DossierWijzigen({ dossier, onOpgeslagen, onVerwijderd }: { dossier: Dossier; onOpgeslagen: () => void; onVerwijderd: () => void }) {
  const [gebouw, setGebouw] = useState(dossier.gebouw);
  const [dag, setDag] = useState(dossier.uitvoering_van);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const [zeker, setZeker] = useState(false);
  const app = useApp();
  const { saneerChecklists, currentUser } = app;
  const log = logboekVanDossier(saneerChecklists, dossier.pd_nummer);
  const [notitie, setNotitie] = useState("");
  const veld = "w-full rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100";
  const gewijzigd = gebouw.trim() !== dossier.gebouw || dag !== dossier.uitvoering_van;

  const opslaan = async () => {
    if (!gebouw.trim()) return setFout("Vul de straatnaam en huisnummers in.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dag)) return setFout("Kies een uitvoeringsdatum.");
    setBezig(true); setFout("");
    // Alles van het dossier meesturen, zodat instellingen die hier niet staan (poster, groepen) blijven zoals ze zijn.
    const r = await bewaarDossier({ ...dossier, gebouw: gebouw.trim(), uitvoering_van: dag, uitvoering_tot: speelruimteTot(dag), bijwerken: true });
    setBezig(false);
    if (!r.ok) return setFout(r.fout ?? "Opslaan is niet gelukt.");
    const dagNL2 = (d: string) => (d ? d.split("-").reverse().join("-") : "—");
    if (dag !== dossier.uitvoering_van) schrijfLog(app, dossier.pd_nummer, { soort: "uitvoeringsdatum", door: currentUser?.naam, tekst: `Uitvoeringsdatum gewijzigd: ${dagNL2(dossier.uitvoering_van)} → ${dagNL2(dag)}` });
    if (gebouw.trim() !== dossier.gebouw) schrijfLog(app, dossier.pd_nummer, { soort: "wijziging", door: currentUser?.naam, tekst: `Naam gewijzigd: ${dossier.gebouw} → ${gebouw.trim()}` });
    onOpgeslagen();
  };

  const verwijder = async () => {
    setBezig(true); setFout("");
    const r = await verwijderDossier(dossier.pd_nummer);
    setBezig(false);
    if (!r.ok) return setFout(r.fout ?? "Verwijderen is niet gelukt.");
    onVerwijderd();
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-ink-200 bg-white p-4 shadow-sm">
        <h3 className="mb-3 text-sm font-bold text-ink-900">Sanering wijzigen</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-semibold text-ink-600">Straatnaam en huisnummers</span>
            <input value={gebouw} onChange={(e) => { setGebouw(e.target.value); setFout(""); }} className={veld} />
          </label>
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-semibold text-ink-600">Uitvoeringsdatum</span>
            <input type="date" value={dag} onChange={(e) => { setDag(e.target.value); setFout(""); }} className={veld} />
          </label>
        </div>
        <p className="mt-2 text-xs text-ink-500">Afspraken die al met bewoners zijn gemaakt, blijven staan. Pas die zo nodig aan bij Verdelen.</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => void opslaan()} disabled={bezig || !gewijzigd}
            className={`${knop} bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-40`}>
            {bezig ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Opslaan
          </button>
        </div>
      </div>

      {/* Logboek: opmerkingen en wijzigingen van de uitvoeringsdatum, met wie en wanneer. */}
      <div className="rounded-2xl border border-ink-200 bg-white p-4 shadow-sm">
        <h3 className="flex items-center gap-2 text-sm font-bold text-ink-900"><History className="h-4 w-4 text-brand-600" /> Logboek</h3>
        <p className="text-xs text-ink-500">Opmerkingen en wijzigingen van de uitvoeringsdatum komen hier vanzelf te staan.</p>
        <div className="mt-3 flex gap-2">
          <input value={notitie} onChange={(e) => setNotitie(e.target.value)} placeholder="Opmerking toevoegen…" className={`${veld} min-w-0 flex-1`}
            onKeyDown={(e) => { if (e.key === "Enter" && notitie.trim()) { schrijfLog(app, dossier.pd_nummer, { soort: "opmerking", door: currentUser?.naam, tekst: notitie.trim() }); setNotitie(""); } }} />
          <button type="button" disabled={!notitie.trim()} onClick={() => { schrijfLog(app, dossier.pd_nummer, { soort: "opmerking", door: currentUser?.naam, tekst: notitie.trim() }); setNotitie(""); }}
            className={`${knop} bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-40`}><MessageSquarePlus className="h-4 w-4" /> Toevoegen</button>
        </div>
        {log.length === 0 ? (
          <p className="mt-3 rounded-lg bg-ink-50 px-3 py-3 text-center text-xs text-ink-500">Nog niets in het logboek.</p>
        ) : (
          <ol className="mt-3 space-y-2">
            {log.map((r) => (
              <li key={r.id} className="flex gap-3 rounded-xl border border-ink-100 px-3 py-2">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${r.soort === "uitvoeringsdatum" ? "bg-amber-500" : r.soort === "opmerking" ? "bg-sky-500" : "bg-ink-400"}`} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm text-ink-900">{r.tekst}</div>
                  <div className="text-[11px] text-ink-500">{new Date(r.op).toLocaleString("nl-NL", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}{r.door ? ` · ${r.door}` : ""}{r.soort === "uitvoeringsdatum" ? " · uitvoeringsdatum" : ""}</div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="rounded-2xl border border-red-200 bg-red-50/50 p-4">
        <h3 className="text-sm font-bold text-red-800">Sanering verwijderen</h3>
        <p className="mt-1 text-xs text-red-700">Haalt {dossier.gebouw || "deze sanering"} met alle adressen en afspraken weg uit Saneren.</p>
        {!zeker ? (
          <button type="button" onClick={() => setZeker(true)} disabled={bezig}
            className={`${knop} mt-3 border border-red-300 bg-white text-red-700 hover:bg-red-100`}>
            <Trash2 className="h-4 w-4" /> Verwijderen
          </button>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-red-800">Weet je het zeker?</span>
            <button type="button" onClick={() => void verwijder()} disabled={bezig}
              className={`${knop} bg-red-600 text-white hover:bg-red-700 disabled:opacity-40`}>
              {bezig ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Ja, verwijderen
            </button>
            <button type="button" onClick={() => setZeker(false)} disabled={bezig} className={`${knop} bg-ink-100 text-ink-700 hover:bg-ink-200`}>Annuleren</button>
          </div>
        )}
      </div>

      {fout && (
        <div className="flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {fout}
        </div>
      )}
    </div>
  );
}

// ── Afronden: met "Dossier bevestigen" staat de sanering op afgerond ──
function Afronden({ dossier, clusters, adressen, naamVan, onWijzig }: {
  dossier: Dossier;
  clusters: DossierDetail["clusters"];
  adressen: FlowAdres[];
  taken: Taak[];
  naamVan: (id?: string | null) => string;
  onWijzig: () => void;
}) {
  const [bezig, setBezig] = useState("");
  const [fout, setFout] = useState("");
  const app = useApp();
  const { saneerChecklists, currentUser } = app;
  // Vóór het bevestigen: moet er een poster in het gebouw worden opgehangen? (verplicht te beantwoorden)
  const [poster, setPoster] = useState<"" | "ja" | "nee">(checklistVanDossier(saneerChecklists, dossier.pd_nummer)?.posterNodig ?? "");
  const formulier = async () => {
    setBezig("formulier"); setFout("");
    try {
      await downloadDossierChecklist({ dossier, adressen, clusters, checklist: checklistVanDossier(saneerChecklists, dossier.pd_nummer), naamVan });
    } catch (e) {
      setFout(e instanceof Error ? `Het formulier kon niet worden gemaakt: ${e.message}` : "Het formulier kon niet worden gemaakt.");
    } finally { setBezig(""); }
  };
  const formulierKnop = (groot = false) => (
    <button type="button" onClick={() => void formulier()} disabled={!!bezig}
      className={`${knop} ${groot ? "w-full py-3.5 text-base sm:w-auto" : "px-3 py-1.5 text-xs"} border border-red-200 bg-white text-red-700 hover:bg-red-50 disabled:opacity-60`}>
      {bezig === "formulier" ? <Loader2 className={groot ? "h-5 w-5 animate-spin" : "h-4 w-4 animate-spin"} /> : <Download className={groot ? "h-5 w-5" : "h-4 w-4"} />} Formulier (PDF)
    </button>
  );
  const zonderNummer = adressen.filter((a) => !a.telefoon.trim()).length;


  // Per uitvoeringsdag, want zo wordt het gereden. Zonder dag komt onderaan te staan.
  const datumVan = (a: FlowAdres) => clusters.find((k) => k.id === a.cluster_id)?.definitieve_datum || "—";
  const perDag = [...adressen.reduce((m, a) => {
    const d = datumVan(a);
    if (!m.has(d)) m.set(d, []);
    m.get(d)!.push(a);
    return m;
  }, new Map<string, FlowAdres[]>())].sort((x, y) => (x[0] === "—" ? 1 : y[0] === "—" ? -1 : x[0].localeCompare(y[0])));

  async function doe(soort: "afronden") {
    if (!poster) { setFout("Geef eerst aan of het ophangen van een poster noodzakelijk is."); return; }
    setBezig(soort); setFout("");
    const r = await rondDossierAf(dossier.pd_nummer, { afboeken: false, toch: true }) // bevestigen is genoeg: geen extra controles;
    setBezig("");
    if (!r.ok) { setFout(r.fout ?? "Mislukt."); return; }
    schrijfLog(app, dossier.pd_nummer, { soort: "wijziging", door: currentUser?.naam, tekst: `Dossier bevestigd · poster ophangen ${poster === "ja" ? "noodzakelijk" : "niet nodig"}` }, { posterNodig: poster });
    onWijzig();
  }

  return (
    <div className="space-y-4">

      {/* ── De lijst waar het om draait ──
          Per adres: wie er woont, op welk nummer je hem bereikt en wanneer de werkzaamheden zijn.
          Dat is wat je aan de opdrachtgever laat zien en wat de ploeg meeneemt. Gegroepeerd per dag,
          want zo wordt het uitgevoerd — en een adres zonder nummer of zonder dag springt eruit. */}
      <div className="overflow-hidden rounded-2xl border border-ink-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 px-4 py-3">
          <div className="min-w-0">
            <h4 className="text-sm font-bold text-ink-900">Alle adressen</h4>
            <span className="text-xs text-ink-500">{adressen.length} adressen · {adressen.filter((a) => a.telefoon.trim()).length} met nummer</span>
          </div>
          {formulierKnop()}
        </div>
        {perDag.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-ink-500">Nog geen adressen.</p>
        ) : perDag.map(([dag, lijst]) => (
          <div key={dag}>
            <div className="flex items-center justify-between gap-2 bg-ink-50/70 px-4 py-2">
              <span className="text-sm font-bold text-ink-800">
                {dag === "—" ? "Nog geen dag afgesproken" : `Uitvoering ${dagNL(dag)}`}
              </span>
              <span className="text-xs text-ink-500">{lijst.length} {lijst.length === 1 ? "adres" : "adressen"}</span>
            </div>
            <div className="divide-y divide-ink-50">
              {lijst.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink-900">
                      {`${a.straat} ${a.huisnummer}${a.toevoeging}`.replace(/\s+/g, " ").trim()}
                    </span>
                    <span className="block truncate text-xs text-ink-500">
                      {a.postcode} {a.plaats}{a.bewoner ? ` · ${a.bewoner}` : ""}
                    </span>
                  </span>
                  {a.telefoon.trim() ? (
                    <a href={`tel:${a.telefoon}`} className="shrink-0 font-mono text-sm font-semibold text-green-700">{a.telefoon}</a>
                  ) : (
                    <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">geen nummer</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>


      {fout && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{fout}</p>}
      {zonderNummer > 0 && (
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> Nog {zonderNummer} {zonderNummer === 1 ? "adres" : "adressen"} zonder telefoonnummer. Een telefoonnummer is verplicht — vul het in bij Adressen.
        </p>
      )}

      {/* Hier houdt het werk op. Het afboeken op het PD-nummer staat op de andere pagina, bij de
          afhandeling — dat is kantoorwerk en het is het moment waarop de facturatie erop kan. */}
      {dossier.status === "afgeboekt" ? (
        <p className="rounded-xl bg-ink-100 px-4 py-3 text-sm font-semibold text-ink-700">
          Dit dossier is afgeboekt op {kortNL(dossier.afgeboekt_op)}. Alleen-lezen.
        </p>
      ) : dossier.status === "afgerond" ? (
        <p className="rounded-xl bg-green-50 px-4 py-3 text-sm font-semibold text-green-800">
          Dossier bevestigd — deze sanering staat op afgerond.
        </p>
      ) : (
        <>
        <div className="rounded-2xl border border-ink-200 bg-white p-4">
          <div className="text-sm font-bold text-ink-900">Poster ophangen noodzakelijk? <span className="text-red-500">*</span></div>
          <p className="text-xs text-ink-500">Beantwoord dit voordat je het dossier bevestigt.</p>
          <div className="mt-2 flex gap-2">
            {(["ja", "nee"] as const).map((k) => (
              <button key={k} type="button" onClick={() => { setPoster(k); setFout(""); }} aria-pressed={poster === k}
                className={`rounded-xl border-2 px-5 py-2 text-sm font-bold capitalize transition ${poster === k ? "border-brand-600 bg-brand-50 text-brand-800" : "border-ink-200 text-ink-600 hover:border-ink-300"}`}>{k}</button>
            ))}
          </div>
        </div>
        <button type="button" onClick={() => void doe("afronden")} disabled={!!bezig || !poster} className={`${knop} w-full bg-brand-600 py-3.5 text-base text-white hover:bg-brand-700 disabled:opacity-60 sm:w-auto`}>
          {bezig === "afronden" ? <Loader2 className="h-5 w-5 animate-spin" /> : <FileCheck2 className="h-5 w-5" />} Dossier bevestigen
        </button>
        </>
      )}

    </div>
  );
}
