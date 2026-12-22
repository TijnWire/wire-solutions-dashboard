import { DocumentKnop } from "../components/DocumentKnop";
import { DEMO } from "../lib/demo";
import { PaginaIcoon } from "../components/PaginaIcoon";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Plus, ArrowLeft, Search, Loader2, AlertCircle,
  FolderOpen, RotateCcw, Trash2, Building2, ChevronRight,
} from "lucide-react";
import { useApp } from "../store/AppContext";
import { DatumKiezer } from "../components/DatumKiezer";
import { SaneerFlow } from "../components/SaneerFlow";
import { SaneerBellijstMorgen } from "../components/SaneerBellijstMorgen";
import { checklistVanDossier, downloadDossierChecklist, schrijfLog } from "../lib/dossierChecklist";
import { Bevestig } from "../components/ui";
import { haalFlowAdressen } from "../lib/saneerflowWerk";
import { useProjectFilter } from "../components/ProjectFilter";
import { WerkTabs, type WerkTab } from "../components/WerkTabs";
import { SaneerAgenda } from "../components/SaneerAgenda";
import {
  haalDossiers, bewaarDossier, verwijderDossier, netPd, pdGeldig, speelruimteTot,
  REGIOS, STATUS_INFO, type Dossier, type Regio,
  haalDossier,
} from "../lib/saneerflow";

// Saneren — pagina 1: het dossier.
// ─────────────────────────────────────────────────────────────────────────────
// Bewust een eigen gezicht, niet de generieke dashboardlayout: deze module draait om één ding per
// dossier — wat is de volgende stap? Daarom staat op elke kaart de eerstvolgende actie, en niet een
// tabel met alles wat er ooit is gebeurd.
//
// Blauw als accentkleur, tegenover het oranje van bodemonderzoek. Twee modules die op elkaar lijken
// maar verschillend werken, moeten er ook verschillend uitzien — anders opent iemand de verkeerde.

const veld = "w-full rounded-xl border border-ink-200 px-4 py-3 text-base outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100";
const label = "mb-1.5 block text-sm font-semibold text-ink-700";

// Hoe ver een dossier is, afgeleid uit de stand. Genoeg voor een balkje op de kaart; de echte
// tellers staan binnenin bij de stappen.
const VOORTGANG: Record<string, number> = {
  nieuw: 5, geimporteerd: 20, verdeeld: 35, in_uitvoering: 55,
  datum_akkoord: 75, poster_geplaatst: 90, afgerond: 100, afgeboekt: 100,
};

// Dezelfde vorm als de Badge bij Brieven & Routes en TAUW: een zachte vulling met een dunne ring.
const STATUS_KLEUR: Record<string, string> = {
  slate: "bg-ink-100 text-ink-600 ring-ink-200",
  indigo: "bg-brand-50 text-brand-700 ring-brand-200",
  amber: "bg-amber-50 text-amber-700 ring-amber-200",
  green: "bg-green-50 text-green-700 ring-green-200",
};

const datumNL = (iso: string) => {
  if (!iso) return "";
  const d = iso.slice(0, 10).split("-");
  return d.length === 3 ? `${Number(d[2])}-${Number(d[1])}-${d[0]}` : iso;
};

// Het werk duurt één dag. De database bewaart nog steeds een periode, en dat is met opzet: het
// tweede veld is de speelruimte waarbinnen de app een andere dag mag voorstellen als iemand niet kan.
// Dat hoeft niemand in te vullen — het volgt uit de gekozen dag.

// ── Nieuw dossier ──
function NieuwDossier({ onKlaar, onAnnuleer }: { onKlaar: (pd: string, regio: Regio) => void; onAnnuleer: () => void }) {
  const [regio, setRegio] = useState<Regio | "">("");
  const [gebouw, setGebouw] = useState("");
  const [omschrijving, setOmschrijving] = useState("");
  const [dag, setDag] = useState("");
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const [washerstel, setWasHerstel] = useState(false);

  // Het PD-nummer vul je niet meer zelf in: de app geeft elk dossier een eigen nummer (de sleutel
  // waaronder alles bij elkaar blijft). De opdrachtgever is altijd Stedin.
  const [pdNet] = useState(() => netPd(`PD${Date.now()}`));

  const bewaar = async (herstelEerst = false) => {
    setFout("");
    if (!pdGeldig(pdNet)) return setFout("Er ging iets mis met het dossiernummer. Probeer het opnieuw.");
    if (!regio) return setFout("Kies een regio.");
    if (!gebouw.trim()) return setFout("Vul de straatnaam en huisnummers in.");
    setBezig(true);
    try {
      if (herstelEerst) await verwijderDossier(pdNet, true);
      // De server kent (tot de volgende update) alleen Zuid/Noord bij het aanmaken; de gekozen regio
      // zetten we er daarom direct daarna op. Bijwerken accepteert elke regio.
      const r = await bewaarDossier({
        pd_nummer: pdNet, regio: "Zuid", opdrachtgever: "Stedin", gebouw: gebouw.trim(), omschrijving,
        uitvoering_van: dag, uitvoering_tot: speelruimteTot(dag), starttijd: "08:00",
        bijwerken: herstelEerst,
      });
      if (!r.ok) { setFout(r.fout ?? "Niet gelukt."); setWasHerstel(!!r.verwijderd); return; }
      await bewaarDossier({ pd_nummer: pdNet, regio, bijwerken: true });
      onKlaar(pdNet, regio);
    } finally { setBezig(false); }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-3 sm:space-y-6">
      <button type="button" onClick={onAnnuleer} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-ink-800">
        <ArrowLeft className="h-4 w-4" /> Terug
      </button>

      <div>
        <h2 className="text-2xl font-bold text-ink-900 lg:text-3xl">Nieuw dossier</h2>
        <p className="text-sm text-ink-500">Alle adressen zoals op papier bij elkaar met klantgegevens.</p>
      </div>

      <div className="space-y-5 rounded-2xl border border-ink-200 bg-white p-5 shadow-sm lg:grid lg:grid-cols-2 lg:gap-x-8 lg:gap-y-6 lg:space-y-0 lg:p-8">
        <div className="lg:col-span-2">
          <span className={label}>Regio</span>
          <div className="flex gap-2">
            {REGIOS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => { setRegio(r); setFout(""); }}
                className={`flex-1 rounded-xl border-2 px-4 py-3 text-sm font-semibold transition-colors ${
                  regio === r ? "border-brand-500 bg-brand-50 text-brand-800" : "border-ink-200 bg-white text-ink-700 hover:bg-ink-50"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        <label className="block lg:col-span-2">
          <span className={label}>Straatnaam en huisnummers</span>
          <input value={gebouw} onChange={(e) => { setGebouw(e.target.value); setFout(""); }} placeholder="bijv. Kerkstraat 1-40" className={veld} />
        </label>

        <label className="block lg:col-span-2">
          <span className={label}>Omschrijving werkzaamheden</span>
          <input value={omschrijving} onChange={(e) => setOmschrijving(e.target.value)} placeholder="bijv. Jute of Rood-Zwart" className={veld} />
        </label>

        <div className="lg:col-span-1">
          <span className={label}>Geplande uitvoeringsdag</span>
          {/* Het werk duurt één dag — het hele gebouw tegelijk. Vandaar één datum en geen periode.
              Kan straks één bewoner niet, dan zoekt de app een andere dag in de weken erna; die
              speelruimte hoef je hier niet in te vullen. */}
          <DatumKiezer value={dag} onChange={setDag} placeholder="Kies de dag" />
          <span className="mt-1 block text-xs text-ink-500">
            Eén dag voor de benodigde adressen. Kan een bewoner niet? Pas dan de geplande uitvoeringsdag aan in overleg met Stedin.
          </span>
        </div>

        {/* Bewoners moeten thuis zijn van 08:00 tot 16:00. Dat is bij elke sanering hetzelfde, dus
            het is geen keuze meer — één vraag minder bij het aanmaken. Per cluster kan het nog
            afwijken als een gebouw dat vraagt. */}
        <div className="self-end rounded-xl bg-brand-50 px-4 py-3 lg:col-span-1">
          <span className="block text-sm font-semibold text-brand-900">Bewoners zijn thuis van 08:00 tot 16:00</span>
          <span className="mt-0.5 block text-xs text-brand-800">Dat is de standaard voor elke sanering.</span>
        </div>
      </div>

      {fout && (
        <div className="flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div>{fout}</div>
            {washerstel && (
              <button type="button" onClick={() => void bewaar(true)} className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700">
                <RotateCcw className="h-3.5 w-3.5" /> Ja, dossier terughalen
              </button>
            )}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => void bewaar(false)}
        disabled={bezig}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 py-3.5 text-base font-bold text-white hover:bg-brand-700 disabled:opacity-60 sm:w-auto"
      >
        {bezig ? <Loader2 className="h-5 w-5 animate-spin" /> : <Plus className="h-5 w-5" />}
        Dossier aanmaken
      </button>
    </div>
  );
}

// ── Overzicht ──
export function SaneerDossiers({ initieelPd }: { archiefExtra?: ReactNode; initieelPd?: string }) {
  const app = useApp();
  const { currentUser, updateUser, saneerChecklists, users } = app;
  // Formulieren die eruit gehaald zijn (nog niet afgesproken) — die staan in Archief › Niet afgesproken (21-12-2026).
  const uitgehaald = useMemo(() => new Set(saneerChecklists.filter((c) => c.uitgehaald).map((c) => c.pdNummer)), [saneerChecklists]);
  const [eruit, setEruit] = useState<Dossier | null>(null);
  const [definitief, setDefinitief] = useState<Dossier | null>(null);
  const [archiefDeel, setArchiefDeel] = useState<"alles" | "niet">("alles");
  const haalEruit = (d: Dossier) => schrijfLog(app, d.pd_nummer, { soort: "wijziging", door: currentUser?.naam, tekst: "Formulier eruit gehaald (nog niet afgesproken) → Archief" }, { uitgehaald: new Date().toISOString() });
  const zetTerug = (d: Dossier) => schrijfLog(app, d.pd_nummer, { soort: "wijziging", door: currentUser?.naam, tekst: "Formulier teruggezet uit het archief" }, { uitgehaald: "" });
  const [dossiers, setDossiers] = useState<Dossier[] | null>(null);
  const [nieuw, setNieuw] = useState(false);
  const [zoek, setZoek] = useState("");
  // Welk dossier staat open? Eén tegelijk — daarbinnen loopt de stappenflow.
  const [open, setOpen] = useState<string | null>(initieelPd ?? null);
  // Dezelfde drie beelden als bij Brieven & Routes en Voorschouwen: waar wordt aan gewerkt, wat kan
  // naar Stedin, en wat is afgehandeld. Het is geen apart vinkje maar precies de stand die de
  // knoppen al zetten — anders houd je twee dingen bij die uit de pas gaan lopen.
  const [tab, setTab] = useState<WerkTab>("overzicht");
  // Lijst of agenda (maandkalender met de geplande adressen per dag).
  const [weergave, setWeergave] = useState<"lijst" | "agenda">("lijst");

  // Regio: alleen de lijst en agenda van die regio tonen (onthouden per toestel).
  // Heeft deze medewerker al eens een formulier ingediend voor een regio (bijv. Den Haag), dan staat die
  // regio standaard aangevinkt zodra hij Saneren opent — op elk toestel, want het staat op zijn account.
  const eigenRegio = (REGIOS as readonly string[]).includes(currentUser?.saneerRegio ?? "") ? (currentUser!.saneerRegio as Regio) : "";
  const [regioKeuze, setRegioKeuze] = useState<Regio | "">(() => { if (eigenRegio) return eigenRegio; try { return (localStorage.getItem("wire.saneerRegio") as Regio) || ""; } catch { return ""; } });
  const kiesRegio = (r: Regio | "") => { setRegioKeuze(r); try { localStorage.setItem("wire.saneerRegio", r); } catch { /* */ } };
  // Het account kan na het openen nog binnenkomen (synchronisatie): zet de standaardregio dan alsnog.
  useEffect(() => { if (eigenRegio) setRegioKeuze(eigenRegio); }, [currentUser?.id, eigenRegio]);

  const laad = () => { void haalDossiers().then(setDossiers); };
  const openDossier = useCallback((pd: string) => setOpen(pd), []);
  useEffect(laad, []);

  const isLeiding = currentUser?.rol === "eigenaar" || currentUser?.rol === "beheer" || currentUser?.rol === "hr";

  // 21-12-2026, op verzoek van Tijn: alle saneerdossiers die vóór 21-12 12:15 zijn aangemaakt eruit.
  // Dit gebeurt hier, zodra de lijst geladen is (dan is de sessie er zeker), met de uitkomst in beeld.
  const [opruim, setOpruim] = useState<{ bezig: boolean; weg: number; fouten: string[] } | null>(null);
  useEffect(() => {
    if (DEMO || !isLeiding || !dossiers || opruim) return; // de demo heeft zijn eigen dossiers
    const GRENS = Date.parse("2026-12-21T11:15:00Z");
    const tijd = (v: string) => { const t = Date.parse(String(v || "").replace(" ", "T") + (/[zZ]|[+-]\d\d:?\d\d$/.test(v || "") ? "" : "Z")); return Number.isFinite(t) ? t : 0; };
    const oud = dossiers.filter((d) => tijd(d.aangemaakt_op) < GRENS);
    if (!oud.length) return;
    setOpruim({ bezig: true, weg: 0, fouten: [] });
    void (async () => {
      let weg = 0; const fouten: string[] = [];
      for (const d of oud) {
        const r = await verwijderDossier(d.pd_nummer);
        if (r.ok) weg++; else fouten.push(`${d.gebouw || d.pd_nummer}: ${r.fout ?? "mislukt"}`);
      }
      setOpruim({ bezig: false, weg, fouten });
      laad();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dossiers, isLeiding]);

  // De telling moet over álle dossiers gaan, niet over wat er na de periodefilter overblijft —
  // anders zegt het tabblad "Archief (0)" terwijl er van vorig jaar tientallen in staan.
  const alle = useMemo(() => (dossiers ?? []).filter((d) => !regioKeuze || (d.regio ?? "").trim().toLowerCase() === regioKeuze.toLowerCase()), [dossiers, regioKeuze]);
  const klaarLijst = useMemo(() => alle.filter((d) => d.status === "afgerond"), [alle]);
  // Een dossier waarvan de uitvoeringsdatum voorbij is, gaat vanzelf naar het archief (09-12-2026).
  const vandaagStr = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const verlopen = (d: Dossier) => { const dt = (d.uitvoering_tot || d.uitvoering_van || "").slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(dt) && dt < vandaagStr; };
  const inArchief = (d: Dossier) => d.status === "afgeboekt" || verlopen(d) || uitgehaald.has(d.pd_nummer);
  const archiefLijst = useMemo(() => alle.filter(inArchief), [alle, vandaagStr, uitgehaald]);
  const nietAfgesproken = useMemo(() => archiefLijst.filter((d) => uitgehaald.has(d.pd_nummer)), [archiefLijst, uitgehaald]);
  const inTab = useMemo(
    // Geen apart tabblad "Klaar voor Stedin" meer: afgeronde dossiers blijven in het overzicht tot ze zijn afgeboekt.
    () => (tab === "archief" ? (archiefDeel === "niet" ? nietAfgesproken : archiefLijst) : alle.filter((d) => !inArchief(d))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [alle, tab, klaarLijst, archiefLijst, vandaagStr, archiefDeel, nietAfgesproken, uitgehaald]
  );

  const filter = useProjectFilter(inTab, {
    datum: (d) => (d.uitvoering_van || d.aangemaakt_op || "").slice(0, 10),
    isOpen: (d) => d.status !== "afgerond" && d.status !== "afgeboekt",
    standaard: "week",
  });
  // In het archief geen periodefilter (anders zie je alleen de huidige week): gewoon alles wat is afgeboekt.
  const basis = tab === "archief" ? inTab : filter.zichtbaar;
  const zichtbaar = useMemo(() => {
    const q = zoek.trim().toLowerCase();
    if (!q) return basis;
    return basis.filter((d) =>
      `${d.pd_nummer} ${d.opdrachtgever} ${d.gebouw} ${d.omschrijving} ${d.regio}`.toLowerCase().includes(q));
  }, [basis, zoek]);

  if (nieuw) return <NieuwDossier onAnnuleer={() => setNieuw(false)} onKlaar={(pd, regio) => { setNieuw(false); kiesRegio(regio); if (currentUser) updateUser(currentUser.id, { saneerRegio: regio }); laad(); setOpen(pd); }} />;
  if (open) return <SaneerFlow pd={open} onTerug={() => { setOpen(null); laad(); }} />;

  return (
    <div className="space-y-5">

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <PaginaIcoon />
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-ink-900">Saneren</h2>
          <p className="text-sm text-ink-500">
            Adressen inlezen, verdelen, en met iedereen in een portiek of straat dezelfde dag afspreken.
          </p>
        </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {isLeiding && (
            <button type="button" onClick={() => setNieuw(true)} className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">
              <Plus className="h-4 w-4" /> Nieuwe sanering
            </button>
          )}
        </div>
      </div>

      {opruim && (opruim.bezig || opruim.fouten.length > 0) && (
        <div className={`rounded-xl px-4 py-3 text-sm ${opruim.fouten.length ? "bg-red-50 text-red-700" : "bg-ink-100 text-ink-700"}`}>
          {opruim.bezig ? "Bestaande dossiers worden verwijderd…" : (
            <>
              <b>{opruim.weg} verwijderd, {opruim.fouten.length} niet gelukt:</b>
              <ul className="mt-1 list-disc pl-5">{opruim.fouten.slice(0, 8).map((f) => <li key={f}>{f}</li>)}</ul>
            </>
          )}
        </div>
      )}

      {/* Een dag van tevoren: vandaag nabellen en vandaag de herinnerings-sms versturen voor de afspraken van morgen. */}
      {tab === "overzicht" && dossiers && <SaneerBellijstMorgen dossiers={alle} />}

      {/* Overzicht / Archief: op dezelfde plek als bij Bodemonderzoeken — onder de kop en de lijsten, boven de dossiers. */}
      <WerkTabs tab={tab} setTab={setTab} klaar={klaarLijst.length} archief={archiefLijst.length} zonderStedin />

      {/* Regio kiezen: lijst en agenda tonen alleen die regio */}
      <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
        {(["", ...REGIOS] as const).map((r) => (
          <button key={r || "alle"} type="button" onClick={() => kiesRegio(r)}
            className={`flex min-w-0 items-center justify-center gap-1 truncate rounded-full border px-2 py-1.5 text-xs font-semibold transition sm:px-3.5 sm:text-sm ${regioKeuze === r ? "border-brand-500 bg-brand-600 text-white" : "border-ink-200 bg-white text-ink-700 hover:bg-ink-50"}`}>
            <span className="truncate">{r || "Alle"}</span>
            {r && dossiers && <span className={`text-xs ${regioKeuze === r ? "text-white/80" : "text-ink-400"}`}>{dossiers.filter((d) => (d.regio ?? "").trim().toLowerCase() === r.toLowerCase() && !inArchief(d)).length}</span>}
          </button>
        ))}
      </div>

      {tab === "overzicht" && (
        <div className="inline-flex rounded-xl bg-ink-100 p-1">
          {(["lijst", "agenda"] as const).map((w) => (
            <button key={w} type="button" onClick={() => setWeergave(w)} className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${weergave === w ? "bg-white text-ink-900 shadow-sm" : "text-ink-500 hover:text-ink-800"}`}>
              {w === "lijst" ? "Lijst" : "Agenda"}
            </button>
          ))}
        </div>
      )}

      {tab === "overzicht" && weergave === "agenda" ? (
        dossiers === null ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink-400"><Loader2 className="h-4 w-4 animate-spin" /> Bezig met ophalen…</div>
        ) : <SaneerAgenda dossiers={alle} onOpenDossier={openDossier} regio={regioKeuze || undefined} />
      ) : (<>
      {tab !== "archief" && filter.balk}
      {tab === "archief" && (
        <div className="flex flex-wrap gap-2">
          {([["alles", "Alles", archiefLijst.length], ["niet", "Niet afgesproken", nietAfgesproken.length]] as const).map(([k, l, n]) => (
            <button key={k} type="button" onClick={() => setArchiefDeel(k)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-bold transition-colors ${archiefDeel === k ? "bg-brand-600 text-white" : "bg-white text-ink-600 ring-1 ring-ink-200 hover:bg-ink-50"}`}>
              {l}<span className={`rounded-full px-1.5 text-xs ${archiefDeel === k ? "bg-white/25" : "bg-ink-100 text-ink-500"}`}>{n}</span>
            </button>
          ))}
        </div>
      )}

      {(dossiers?.length ?? 0) > 4 && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek op straat of regio…"
            className="w-full rounded-xl border border-ink-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100" />
        </div>
      )}

      {dossiers === null ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink-400">
          <Loader2 className="h-4 w-4 animate-spin" /> Bezig met ophalen…
        </div>
      ) : zichtbaar.length === 0 ? (
        <div className="wire-donker rounded-2xl border border-dashed border-ink-300 bg-white p-12 text-center">
          <FolderOpen className="mx-auto h-10 w-10 text-ink-300" />
          <p className="mt-3 text-sm text-ink-500">
            {zoek ? `Geen dossier gevonden voor "${zoek}".`
              : tab === "stedin" ? "Nog niets klaar voor Stedin. Zodra het werk van een dossier is afgerond, staat het hier klaar om af te boeken."
              : tab === "archief" ? (archiefDeel === "niet" ? "Geen formulieren die eruit zijn gehaald." : "Het archief is nog leeg.")
              : isLeiding ? "Nog geen saneringen. Maak er een aan met Nieuwe sanering." : "Er zijn nog geen dossiers."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {zichtbaar.map((d) => {
            const info = STATUS_INFO[d.status] ?? STATUS_INFO.nieuw;
            return (
              <div key={d.pd_nummer} className="overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-card transition-shadow hover:shadow-cardhover">
              <button
                type="button"
                onClick={() => setOpen(d.pd_nummer)}
                className="w-full p-4 text-left"
              >
                {/* Zelfde opbouw als bij TAUW: een icoon, de naam van de locatie groot, en de rest
                    eronder. Het PD-nummer is een administratief kenmerk — je herkent een klus aan de
                    plek, niet aan elf cijfers. Dus dat staat klein bij de details. */}
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-brand-50 p-2.5 text-brand-600"><Building2 className="h-5 w-5" /></div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-ink-900">{d.gebouw || d.omschrijving || "Sanering"}</div>
                    <div className="truncate text-xs text-ink-500">
                      {[d.opdrachtgever, d.regio, d.adressen ? `${d.adressen} adressen` : ""].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  {uitgehaald.has(d.pd_nummer) && <span className="shrink-0 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-bold text-red-700 ring-1 ring-inset ring-red-200">Niet afgesproken</span>}
                  {d.status !== "verdeeld" && !uitgehaald.has(d.pd_nummer) && <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS_KLEUR[info.kleur]}`}>{info.label}</span>}
                  <ChevronRight className="h-5 w-5 shrink-0 text-ink-300" />
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                  <span className="font-semibold text-brand-700">{info.volgende}</span>
                  <span className="text-ink-500">
                    {d.uitvoering_van ? `uitvoering ${datumNL(d.uitvoering_van)}` : "nog geen dag"}
                    {` · ${d.starttijd || "08:00"}–16:00`}
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-ink-100">
                  <div className="h-full rounded-full bg-green-500 transition-all"
                    style={{ width: `${Math.round(((VOORTGANG[d.status] ?? 0) / 100) * 100)}%` }} />
                </div>
              </button>
              {/* Formulier (PDF) (21-12-2026): de checklist zoals hij in het project staat, aangevuld met de
                  namen, telefoonnummers, opmerkingen en uitvoeringsdatum uit het dossier. */}
              <div className="flex flex-wrap items-center gap-2 border-t border-ink-100 px-4 py-2.5">
                <DocumentKnop pdf label="Formulier (PDF)" onClick={() => void (async () => {
                  const [det, adr] = await Promise.all([haalDossier(d.pd_nummer), haalFlowAdressen(d.pd_nummer)]);
                  if (!det) return;
                  await downloadDossierChecklist({ dossier: det.dossier, adressen: adr.adressen, clusters: det.clusters, checklist: checklistVanDossier(saneerChecklists, d.pd_nummer), naamVan: (id) => users.find((u) => u.id === id)?.naam ?? "—" });
                })()} />
                {isLeiding && !uitgehaald.has(d.pd_nummer) && tab !== "archief" && (
                  <button type="button" onClick={() => setEruit(d)}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-ink-500 hover:bg-red-50 hover:text-red-700">
                    <Trash2 className="h-3.5 w-3.5" /> Eruit halen
                  </button>
                )}
                {isLeiding && uitgehaald.has(d.pd_nummer) && (
                  <span className="ml-auto flex items-center gap-1.5">
                    <button type="button" onClick={() => zetTerug(d)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50">
                      <RotateCcw className="h-3.5 w-3.5" /> Terugzetten
                    </button>
                    <button type="button" onClick={() => setDefinitief(d)}
                      className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50">
                      <Trash2 className="h-3.5 w-3.5" /> Definitief verwijderen
                    </button>
                  </span>
                )}
              </div>
              </div>
            );
          })}
        </div>
      )}


      </>)}

      <Bevestig open={!!eruit} titel="Weet je het zeker om dit formulier eruit te halen?"
        tekst={eruit ? `${eruit.gebouw || "Dit formulier"} gaat naar Archief › Niet afgesproken. Daar kun je het altijd terugzetten.` : ""}
        bevestigLabel="Ja, eruit halen"
        onBevestig={() => { if (eruit) haalEruit(eruit); setEruit(null); }}
        onAnnuleer={() => setEruit(null)} />
      <Bevestig open={!!definitief} titel="Definitief verwijderen?"
        tekst={definitief ? `${definitief.gebouw || "Dit formulier"} wordt met alle adressen en afspraken verwijderd. Dit kan niet ongedaan worden.` : ""}
        bevestigLabel="Ja, definitief verwijderen"
        onBevestig={() => { const d = definitief; setDefinitief(null); if (d) void verwijderDossier(d.pd_nummer).then(() => laad()); }}
        onAnnuleer={() => setDefinitief(null)} />
    </div>
  );
}
