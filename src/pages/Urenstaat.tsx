import { PaginaIcoon } from "../components/PaginaIcoon";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, ChevronDown, Plus, Copy, Trash2, Wallet, FileSpreadsheet, SlidersHorizontal, Save, ArrowLeft, ArrowRight, Clock, CheckCircle2, Circle, Users2, Search, CalendarCheck, AlertCircle } from "lucide-react";
import { useApp } from "../store/AppContext";
import { useNav } from "../store/NavContext";
import { Card, Bevestig } from "../components/ui";
import { Keuze } from "../components/Keuze";
import { DatumKiezer } from "../components/DatumKiezer";
import { TijdKiezer } from "../components/TijdKiezer";
import { feestdagNaam } from "../lib/feestdagen";
import { exporteerUrenstaat } from "../lib/urenstaatExcel";
import { WERK_CATEGORIEEN, werkCategorieNaam } from "../lib/lopendWerk";
import type { Bedrijf, Urenregel, Uursoort, User } from "../lib/types";

const DAGNAAM = ["zo", "ma", "di", "wo", "do", "vr", "za"];
const toISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const maandagVan = (d: Date) => { const x = new Date(d); const dow = (x.getDay() + 6) % 7; x.setDate(x.getDate() - dow); x.setHours(0, 0, 0, 0); return x; };
const weekNr = (d: Date) => {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dag = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - dag + 3);
  const eersteDonderdag = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  const fd = (eersteDonderdag.getUTCDay() + 6) % 7;
  eersteDonderdag.setUTCDate(eersteDonderdag.getUTCDate() - fd + 3);
  return 1 + Math.round((t.getTime() - eersteDonderdag.getTime()) / (7 * 24 * 3600 * 1000));
};
const uurTekst = (n: number) => (Number.isInteger(n) ? String(n) : (Math.round(n * 100) / 100).toString().replace(".", ","));
// Het dagbereik van een week: "13 – 19 jul 2026", of "29 jun – 5 jul 2026" als de week over de
// maandgrens loopt. De maand niet twee keer noemen scheelt ruimte in de weekkeuze.
const weekBereik = (maandagISO: string) => {
  const ma = new Date(maandagISO + "T00:00:00");
  const zo = new Date(ma); zo.setDate(zo.getDate() + 6);
  const eind = zo.toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric" });
  const begin = ma.getMonth() === zo.getMonth()
    ? String(ma.getDate())
    : ma.toLocaleDateString("nl-NL", { day: "numeric", month: "short" });
  return `${begin} – ${eind}`;
};
const klok = (n: number) => `${String(Math.floor(n)).padStart(2, "0")}:${String(Math.round((n % 1) * 60)).padStart(2, "0")}`;

// Totaal = eindtijd − begintijd − pauze. Loopt de eindtijd over middernacht, dan telt de nachtdienst door.
export function berekenUren(begin?: string, eind?: string, pauze?: number): number | null {
  if (!begin || !eind) return null;
  const [bh, bm] = begin.split(":").map(Number);
  const [eh, em] = eind.split(":").map(Number);
  if (![bh, bm, eh, em].every((n) => Number.isFinite(n))) return null;
  let min = eh * 60 + em - (bh * 60 + bm);
  if (min < 0) min += 24 * 60;
  min -= Math.max(0, pauze || 0);
  return Math.max(0, Math.round((min / 60) * 100) / 100);
};

const STANDAARD_UURSOORTEN: Uursoort[] = [
  { id: "regulier", code: "", label: "Regulier" },
  { id: "overwerk", code: "", label: "Overwerk" },
];

// Standaard werkdag voor een nieuwe regel — per regel altijd zelf aan te passen.
const STANDAARD_BEGIN = "09:00";
const STANDAARD_EIND = "17:30";
const STANDAARD_PAUZE = 30;
const STANDAARD_DAG = 8; // uren per volle werkdag
// De werkweek loopt standaard van maandag t/m vrijdag; deze twee zet je er zelf bij als het nodig is.
const WEEKEND = [{ offset: 5, naam: "Zaterdag" }, { offset: 6, naam: "Zondag" }];

// Waar je op kunt filteren. "" = alles; ALGEMEEN staat voor regels zonder project — dat is iets
// anders dan "alle projecten", vandaar een eigen sleutel in plaats van een lege waarde.
const ALGEMEEN = "__algemeen";
const PROJECT_FILTERS = [
  { id: "", naam: "Alle projecten" },
  ...WERK_CATEGORIEEN,
  { id: ALGEMEEN, naam: "Algemeen" },
];
const regelPastBijProject = (projectId: string | undefined, filter: string) =>
  !filter || (filter === ALGEMEEN ? !projectId : projectId === filter);
// Contracturen per week; staat er niets ingevuld, dan 40 (zelfde afspraak als bij Vrije dagen).
const STANDAARD_CONTRACT = 40;
const contractUren = (u: User) => (u.contract?.uren != null ? u.contract.uren : STANDAARD_CONTRACT);

// Eindtijd = begintijd + gewerkte uren + pauze. 09:00 + 8 u + 30 min = 17:30.
const eindNa = (begin: string, uren: number, pauze: number) => {
  const [h, m] = begin.split(":").map(Number);
  const tot = h * 60 + m + Math.round(uren * 60) + Math.max(0, pauze || 0);
  return `${String(Math.floor(tot / 60) % 24).padStart(2, "0")}:${String(tot % 60).padStart(2, "0")}`;
};

// Op welk onderdeel zijn de uren geboekt (of Algemeen).
const projectNaam = (id?: string) => werkCategorieNaam(id) ?? "Algemeen";
const uursoortenVan = (b: Bedrijf): Uursoort[] => (b.uursoorten?.length ? b.uursoorten : STANDAARD_UURSOORTEN);
const uursoortLabel = (u: Uursoort) => [u.code, u.label].filter(Boolean).join(" · ");

// Alle velden in een tabelrij zijn even hoog (34px): dezelfde padding en tekstgrootte.
// Keuze size="rij", DatumKiezer compact en TijdKiezer size="rij" komen op precies dezelfde maat uit.
const veld = "w-full rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-sm text-ink-800 outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100";

// ── Uursoorten beheren (zelf de lijst bepalen, net als de tarieven bij Facturen) ──
function UursoortBeheer({ bedrijf, updateBedrijf, onKlaar }: { bedrijf: Bedrijf; updateBedrijf: (p: Partial<Bedrijf>) => void; onKlaar: () => void }) {
  const [rijen, setRijen] = useState<Uursoort[]>(() => uursoortenVan(bedrijf).map((u) => ({ ...u })));
  const zet = (id: string, patch: Partial<Uursoort>) => setRijen((r) => r.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const voegToe = () => setRijen((r) => [...r, { id: `us-${Date.now()}-${r.length}`, code: "", label: "" }]);
  const opslaan = () => { updateBedrijf({ uursoorten: rijen.filter((x) => x.code.trim() || x.label.trim()) }); onKlaar(); };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <button type="button" onClick={onKlaar} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-ink-800"><ArrowLeft className="h-4 w-4" /> Terug naar de urenstaat</button>
      <div className="flex items-start gap-3">
        <PaginaIcoon />
      <div className="min-w-0">
        <h2 className="text-xl font-bold text-ink-900">Uursoorten</h2>
        <p className="text-sm text-ink-500">De soorten uren die je op een regel kunt kiezen (bijv. code UT35061 · UT Level II Engineer). Pas ze hier aan; ze verschijnen meteen in de keuzelijst.</p>
      </div>
      </div>
      <Card className="space-y-3 p-4">
        <div className="hidden gap-2 px-1 text-xs font-semibold text-ink-500 sm:grid sm:grid-cols-[9rem_1fr_2rem]">
          <span>Code</span><span>Omschrijving</span><span />
        </div>
        {rijen.length === 0 ? (
          <p className="px-1 py-3 text-sm text-ink-400">Nog geen uursoorten. Voeg er een toe.</p>
        ) : rijen.map((u) => (
          <div key={u.id} className="grid grid-cols-1 gap-2 sm:grid-cols-[9rem_1fr_2rem] sm:items-center">
            <input value={u.code} onChange={(e) => zet(u.id, { code: e.target.value })} placeholder="UT35061" className={veld} />
            <input value={u.label} onChange={(e) => zet(u.id, { label: e.target.value })} placeholder="UT Level II Engineer" className={veld} />
            <button type="button" onClick={() => setRijen((r) => r.filter((x) => x.id !== u.id))} className="justify-self-end rounded-lg p-2 text-red-400 hover:bg-red-50 hover:text-red-600" title="Uursoort verwijderen"><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
        <button type="button" onClick={voegToe} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-brand-600 hover:bg-brand-50"><Plus className="h-4 w-4" /> Uursoort toevoegen</button>
      </Card>
      <div className="flex gap-2">
        <button type="button" onClick={opslaan} className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-bold text-white hover:bg-brand-700"><Save className="h-4 w-4" /> Opslaan</button>
        <button type="button" onClick={onKlaar} className="rounded-xl border border-ink-200 bg-white px-5 py-3 text-sm font-semibold text-ink-700 hover:bg-ink-50">Annuleren</button>
      </div>
    </div>
  );
}

// ── Medewerker kiezen: een scrollbaar menu met zoekveld waarin je meteen ziet wie je deze week
// al hebt ingevuld ("Klaar") en wie nog moet ("Nog te doen"). Het menu hangt via een portal aan
// het scherm, zodat het niet wordt afgeknipt door de kaart eromheen. ──
type UrenStatus = "leeg" | "deels" | "klaar";
const STATUS_ICOON: Record<UrenStatus, JSX.Element> = {
  klaar: <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600" />,
  deels: <AlertCircle className="h-4 w-4 shrink-0 text-amber-500" />,
  leeg: <Circle className="h-4 w-4 shrink-0 text-ink-300" />,
};

function MedewerkerKiezer({ medewerkers, waarde, onKies, urenVan, contractVan, statusVan, totaalIedereen }: {
  medewerkers: User[];
  waarde: string; // "" = iedereen
  onKies: (id: string) => void;
  urenVan: (id: string) => number;
  contractVan: (u: User) => number;
  statusVan: (u: User) => UrenStatus;
  totaalIedereen: number;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const [zoek, setZoek] = useState("");
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const zoekRef = useRef<HTMLInputElement | null>(null);
  const HOOGTE = 392;

  const openen = () => {
    setZoek("");
    const r = btnRef.current?.getBoundingClientRect();
    if (r) {
      let top = r.bottom + 4;
      if (top + HOOGTE > window.innerHeight - 8) top = Math.max(8, r.top - HOOGTE - 4);
      const breedte = Math.max(r.width, 288);
      setPos({ top, left: Math.min(r.left, window.innerWidth - breedte - 8), width: breedte });
    }
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    setTimeout(() => zoekRef.current?.focus(), 0); // direct kunnen typen
    const buiten = (e: MouseEvent) => { if (btnRef.current?.contains(e.target as Node) || popRef.current?.contains(e.target as Node)) return; setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    // Sluiten als de pagina eronder scrolt, maar niet als je in de lijst zelf scrolt.
    const bijScroll = (e: Event) => { if (popRef.current?.contains(e.target as Node)) return; setOpen(false); };
    const bijResize = () => setOpen(false);
    document.addEventListener("mousedown", buiten);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", bijScroll, true);
    window.addEventListener("resize", bijResize);
    return () => {
      document.removeEventListener("mousedown", buiten);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", bijScroll, true);
      window.removeEventListener("resize", bijResize);
    };
  }, [open]);

  const q = zoek.trim().toLowerCase();
  const gevonden = medewerkers.filter((u) => !q || u.naam.toLowerCase().includes(q) || (u.functie ?? "").toLowerCase().includes(q));
  const teDoen = gevonden.filter((u) => statusVan(u) === "leeg");
  const deels = gevonden.filter((u) => statusVan(u) === "deels");
  const klaar = gevonden.filter((u) => statusVan(u) === "klaar");
  const gekozen = medewerkers.find((u) => u.id === waarde);
  const gekozenUren = gekozen ? urenVan(gekozen.id) : 0;

  const kies = (id: string) => { onKies(id); setOpen(false); };
  const rij = (u: User) => {
    const n = urenVan(u.id);
    const st = statusVan(u);
    const actief = u.id === waarde;
    return (
      <button key={u.id} type="button" onClick={() => kies(u.id)} className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm outline-none ${actief ? "bg-brand-50 font-semibold text-brand-700" : "text-ink-700 hover:bg-ink-50"}`}>
        {STATUS_ICOON[st]}
        <span className="min-w-0 flex-1 truncate">{u.naam}</span>
        <span className={`shrink-0 text-xs tabular-nums ${st === "klaar" ? "font-semibold text-ink-600" : st === "deels" ? "font-semibold text-amber-600" : "text-ink-300"}`}>
          {st === "leeg" ? "—" : `${uurTekst(n)}/${uurTekst(contractVan(u))} u`}
        </span>
      </button>
    );
  };
  const kop = (tekst: string, n: number) => (
    <div className="sticky top-0 z-10 bg-white px-2.5 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wide text-ink-400">{tekst} ({n})</div>
  );

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openen())}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2 text-sm outline-none transition-colors hover:border-ink-300 focus:border-brand-400 focus:ring-2 focus:ring-brand-100 ${open ? "border-brand-400 ring-2 ring-brand-100" : "border-ink-200"}`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {gekozen ? STATUS_ICOON[statusVan(gekozen)] : <Users2 className="h-4 w-4 shrink-0 text-ink-400" />}
          <span className="truncate font-semibold text-ink-800">{gekozen ? gekozen.naam : "Iedereen"}</span>
          <span className="shrink-0 text-xs text-ink-400">
            {gekozen ? (gekozenUren > 0 ? `${uurTekst(gekozenUren)}/${uurTekst(contractVan(gekozen))} u` : "nog geen uren") : `${uurTekst(totaalIedereen)} u`}
          </span>
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-ink-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && pos && createPortal(
        <div ref={popRef} style={{ position: "fixed", top: pos.top, left: pos.left, width: pos.width }} className="z-[60] overflow-hidden rounded-xl border border-ink-200 bg-white shadow-cardhover">
          <div className="flex items-center gap-1.5 border-b border-ink-100 px-2.5 py-2">
            <Search className="h-4 w-4 shrink-0 text-ink-400" />
            <input
              ref={zoekRef}
              value={zoek}
              onChange={(e) => setZoek(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); const eerste = [...teDoen, ...klaar][0]; if (eerste) kies(eerste.id); } }}
              placeholder="Zoek een medewerker…"
              className="w-full bg-transparent text-sm text-ink-800 outline-none placeholder:text-ink-400"
            />
          </div>
          <div className="scrollbar-thin max-h-80 overflow-auto p-1">
            {!q && (
              <button type="button" onClick={() => kies("")} className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm outline-none ${waarde === "" ? "bg-brand-50 font-semibold text-brand-700" : "text-ink-700 hover:bg-ink-50"}`}>
                <Users2 className="h-4 w-4 shrink-0 text-ink-400" />
                <span className="min-w-0 flex-1 truncate">Iedereen</span>
                <span className="shrink-0 text-xs font-semibold tabular-nums text-ink-500">{uurTekst(totaalIedereen)} u</span>
              </button>
            )}
            {gevonden.length === 0 && <div className="px-3 py-6 text-center text-sm text-ink-400">Niemand gevonden</div>}
            {teDoen.length > 0 && kop("Nog te doen", teDoen.length)}
            {teDoen.map(rij)}
            {deels.length > 0 && kop("Niet compleet", deels.length)}
            {deels.map(rij)}
            {klaar.length > 0 && kop("Klaar", klaar.length)}
            {klaar.map(rij)}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

// ── Weekrooster: één medewerker, één rij per dag (ma t/m zo). Geen herhaalde Medewerker/Datum-
// kolommen meer. Uursoort/project/tijden zet je één keer bovenaan en pas je "toe op alle dagen";
// per dag blijft alles los aanpasbaar. Onderliggend blijft elke dag gewoon een Urenregel — dit is
// puur een andere weergave/invoer, er verandert niets aan hoe de uren worden opgeslagen. ──
function WeekRooster({ weekDate, medewerker, regels, vorigeWeekRegels, uursoorten, verlof, addUren, updateUren, deleteUren, zet }: {
  weekDate: Date;
  medewerker: User;
  regels: Urenregel[];            // regels van deze medewerker, deze week (alle projecten)
  vorigeWeekRegels: Urenregel[];  // idem, week ervoor (voor "kopieer vorige week")
  uursoorten: Uursoort[];
  verlof: { medewerkerId: string; status: string; van: string; tot: string; type: string }[];
  addUren: (r: Omit<Urenregel, "id">) => void;
  updateUren: (id: string, patch: Partial<Urenregel>) => void;
  deleteUren: (id: string) => void;
  zet: (r: Urenregel, patch: Partial<Urenregel>) => void;
}) {
  const [toepas, setToepas] = useState({ uursoortId: uursoorten[0]?.id as string | undefined, projectId: "", begin: STANDAARD_BEGIN, eind: STANDAARD_EIND, pauze: STANDAARD_PAUZE });

  const dagen = Array.from({ length: 7 }, (_, i) => { const d = new Date(weekDate); d.setDate(d.getDate() + i); return toISO(d); });
  const regelsVanDag = (iso: string) => regels.filter((r) => r.datum === iso).sort((a, b) => (a.begin ?? "").localeCompare(b.begin ?? ""));
  const weekTotaal = regels.reduce((s, r) => s + (Number(r.uren) || 0), 0);

  const maakRegel = (iso: string, patch?: Partial<Urenregel>) => addUren({
    medewerkerId: medewerker.id,
    datum: iso,
    uursoortId: toepas.uursoortId,
    projectId: toepas.projectId || undefined,
    begin: toepas.begin,
    eind: toepas.eind,
    pauze: toepas.pauze,
    uren: berekenUren(toepas.begin, toepas.eind, toepas.pauze) ?? 0,
    notitie: "",
    ...patch,
  });

  // Zet de weekinstelling op elke werkdag (ma t/m vr): bestaande dagen bijwerken, lege dagen aanmaken.
  const toepassenOpAlle = () => {
    for (let i = 0; i < 5; i++) {
      const iso = dagen[i];
      const dr = regelsVanDag(iso);
      if (dr.length === 0) maakRegel(iso);
      else dr.forEach((r) => zet(r, { begin: toepas.begin, eind: toepas.eind, pauze: toepas.pauze, uursoortId: toepas.uursoortId, projectId: toepas.projectId || undefined }));
    }
  };

  // Neemt de vorige week één-op-één over (zelfde tijden/projecten, +7 dagen). Alleen aan te klikken
  // als deze week nog leeg is, zodat het nooit dubbele uren oplevert.
  const kopieerVorige = () => {
    vorigeWeekRegels.forEach((r) => {
      const d = new Date(r.datum + "T00:00:00"); d.setDate(d.getDate() + 7);
      const { id: _id, ...rest } = r; void _id;
      addUren({ ...rest, datum: toISO(d) });
    });
  };

  // 7-koloms raster alleen vanaf sm: (desktop). Op mobiel blijft de rij een flex-kolom
  // (gestapeld kaartje), dus geen van deze grid-utilities mag naar mobiel lekken.
  const kolommenSm = "sm:grid sm:grid-cols-[132px_88px_88px_76px_84px_minmax(0,1fr)_36px] sm:items-center sm:gap-2";
  const usOpties = [{ waarde: "", label: "—" }, ...uursoorten.map((u) => ({ waarde: u.id, label: uursoortLabel(u) }))];
  const projOpties = [{ waarde: "", label: "Algemeen" }, ...WERK_CATEGORIEEN.map((c) => ({ waarde: c.id, label: c.naam }))];

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 bg-ink-50/60 px-5 py-3">
        <div className="flex items-center gap-2">
          <CalendarCheck className="h-4 w-4 text-brand-600" />
          <h3 className="text-sm font-bold text-ink-900">Weekrooster · {medewerker.naam}</h3>
        </div>
        <button
          type="button"
          onClick={kopieerVorige}
          disabled={regels.length > 0 || vorigeWeekRegels.length === 0}
          title={regels.length > 0 ? "Deze week heeft al uren" : vorigeWeekRegels.length === 0 ? "Vorige week is leeg" : "Neem de vorige week over"}
          className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-3 py-1.5 text-xs font-semibold text-ink-600 hover:bg-ink-50 disabled:opacity-40"
        >
          <Copy className="h-3.5 w-3.5" /> Kopieer vorige week
        </button>
      </div>

      {/* Week-brede instelling: één keer zetten → op alle werkdagen toepassen */}
      <div className="border-b border-ink-100 p-3">
        <div className="rounded-xl border border-brand-100 bg-brand-50 p-3">
          <div className="flex flex-wrap items-end gap-3">
            <span className="pb-1.5 text-xs font-bold uppercase tracking-wide text-brand-700">Voor de hele week</span>
            <div className="w-40">
              <label className="mb-1 block text-[11px] font-semibold text-ink-500">Uursoort</label>
              <Keuze value={toepas.uursoortId ?? ""} onChange={(w) => setToepas((t) => ({ ...t, uursoortId: w || undefined }))} size="rij" opties={usOpties} title="Uursoort" />
            </div>
            <div className="w-40">
              <label className="mb-1 block text-[11px] font-semibold text-ink-500">Project</label>
              <Keuze value={toepas.projectId} onChange={(w) => setToepas((t) => ({ ...t, projectId: w }))} size="rij" opties={projOpties} title="Project" />
            </div>
            <div className="w-24">
              <label className="mb-1 block text-[11px] font-semibold text-ink-500">Begin</label>
              <TijdKiezer value={toepas.begin} onChange={(t) => setToepas((s) => ({ ...s, begin: t }))} size="rij" title="Begintijd" />
            </div>
            <div className="w-24">
              <label className="mb-1 block text-[11px] font-semibold text-ink-500">Eind</label>
              <TijdKiezer value={toepas.eind} onChange={(t) => setToepas((s) => ({ ...s, eind: t }))} size="rij" title="Eindtijd" />
            </div>
            <div className="w-20">
              <label className="mb-1 block text-[11px] font-semibold text-ink-500">Pauze</label>
              <input inputMode="numeric" value={toepas.pauze} onChange={(e) => { const n = parseInt(e.target.value.replace(/\D/g, ""), 10); setToepas((s) => ({ ...s, pauze: Number.isFinite(n) ? n : 0 })); }} className={veld} />
            </div>
            <button type="button" onClick={toepassenOpAlle} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-bold text-white hover:bg-brand-700">
              <CalendarCheck className="h-4 w-4" /> Toepassen op alle dagen
            </button>
          </div>
          <p className="mt-2 text-[11px] text-ink-400">Zet je hier iets, dan geldt het voor elke werkdag (ma t/m vr). Per dag pas je het daarna los aan als het afwijkt.</p>
        </div>
      </div>

      {/* Kolomkoppen — alleen op desktop; op mobiel heeft elke dag zijn eigen labels. */}
      <div className={`${kolommenSm} hidden border-b border-ink-100 px-5 py-2 text-[11px] font-bold uppercase tracking-wide text-ink-400`}>
        <span>Dag</span><span>Begin</span><span>Eind</span><span>Pauze</span><span>Totaal</span><span>Uursoort · project · opmerking</span><span />
      </div>

      {/* De zeven dagen. Op mobiel is elke dag een gestapeld kaartje (velden onder elkaar met labels);
          op desktop (sm+) één platte rij via het 7-koloms raster. */}
      <div className="divide-y divide-ink-100 sm:divide-ink-50">
        {dagen.map((iso, i) => {
          const weekend = i >= 5;
          const dr = regelsVanDag(iso);
          const d = new Date(iso + "T00:00:00");
          const fd = feestdagNaam(iso);
          const vrij = verlof.find((v) => v.medewerkerId === medewerker.id && v.status === "Goedgekeurd" && v.van <= iso && v.tot >= iso);
          const datumLabel = d.toLocaleDateString("nl-NL", { day: "numeric", month: "short" });
          const dagVol = ["Maandag", "Dinsdag", "Woensdag", "Donderdag", "Vrijdag", "Zaterdag", "Zondag"][i];
          // Klein label boven een veld op mobiel (op desktop verborgen; daar staan de kolomkoppen al).
          const veldLabel = (t: string) => <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wide text-ink-400 sm:hidden">{t}</span>;

          if (dr.length === 0) {
            // Lege dag: werkdag = snel toevoegen; weekend = grijs met "werkdag toevoegen".
            return (
              <div key={iso} className={`flex flex-col gap-2 px-4 py-3 ${kolommenSm} sm:px-5 sm:py-2.5 ${weekend ? "bg-ink-50/50" : ""}`}>
                <div>
                  <div className={`text-sm font-bold ${weekend ? "text-ink-400" : "text-ink-700"}`}>{dagVol}</div>
                  <div className="text-[11px] text-ink-400">{datumLabel}{fd ? ` · ${fd}` : ""}{vrij ? ` · ${vrij.type}` : ""}</div>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-sm text-ink-400 sm:col-span-5">
                  {weekend ? "Vrij" : fd ? fd : vrij ? `${vrij.type} (verlof)` : "Geen uren"}
                  <button type="button" onClick={() => maakRegel(iso)} className="inline-flex items-center gap-1 rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-brand-600 hover:bg-brand-50">
                    <Plus className="h-3.5 w-3.5" /> {weekend ? "Werkdag toevoegen" : "Toevoegen"}
                  </button>
                </div>
                <div className="hidden sm:block" />
              </div>
            );
          }

          // Eén of meer periodes op deze dag. De dagnaam staat alleen bij de eerste; extra periodes ingesprongen.
          return (
            <div key={iso} className={fd || vrij ? "bg-amber-50/40" : ""}>
              {dr.map((r, idx) => (
                <div key={r.id} className={`flex flex-col gap-2.5 px-4 py-3 ${kolommenSm} sm:gap-2 sm:px-5 sm:py-2`}>
                  {/* Dag (+ op mobiel de acties rechtsboven) */}
                  <div className="flex items-start justify-between sm:block">
                    <div>
                      {idx === 0 ? (
                        <>
                          <div className="text-sm font-bold text-ink-900">{dagVol}</div>
                          <div className="text-[11px] text-ink-400">{datumLabel}{fd ? ` · ${fd}` : ""}{vrij ? ` · ${vrij.type}` : ""}</div>
                        </>
                      ) : (
                        <div className="text-[11px] italic text-ink-400">— extra periode</div>
                      )}
                    </div>
                    <div className="flex items-center gap-0.5 sm:hidden">
                      {idx === dr.length - 1 && (
                        <button type="button" onClick={() => maakRegel(iso, { begin: r.eind ?? STANDAARD_BEGIN, eind: eindNa(r.eind ?? STANDAARD_BEGIN, STANDAARD_DAG, 0), pauze: 0 })} title="Extra periode op deze dag" className="rounded-lg p-2 text-ink-400 hover:bg-ink-100 hover:text-brand-600"><Plus className="h-4 w-4" /></button>
                      )}
                      <button type="button" onClick={() => deleteUren(r.id)} title="Periode verwijderen" className="rounded-lg p-2 text-red-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </div>

                  {/* Begin/Eind/Pauze/Totaal — mobiel als 4-koloms grid met labels; desktop als losse cellen. */}
                  <div className="grid grid-cols-4 gap-2 sm:contents">
                    <div>{veldLabel("Begin")}<TijdKiezer value={r.begin ?? ""} onChange={(t) => zet(r, { begin: t })} size="rij" placeholder="--:--" title="Begintijd" /></div>
                    <div>{veldLabel("Eind")}<TijdKiezer value={r.eind ?? ""} onChange={(t) => zet(r, { eind: t })} size="rij" placeholder="--:--" title="Eindtijd" /></div>
                    <div>{veldLabel("Pauze")}<input inputMode="numeric" value={r.pauze ?? 0} onChange={(e) => { const n = parseInt(e.target.value.replace(/\D/g, ""), 10); zet(r, { pauze: Number.isFinite(n) ? n : 0 }); }} aria-label="Pauze in minuten" className={veld} /></div>
                    <div>{veldLabel("Totaal")}<input inputMode="decimal" value={uurTekst(Number(r.uren) || 0)} onChange={(e) => { const n = parseFloat(e.target.value.replace(",", ".")); updateUren(r.id, { uren: Number.isFinite(n) && n >= 0 ? n : 0 }); }} aria-label="Totaal uren" className={veld + " bg-ink-50 font-semibold"} /></div>
                  </div>

                  {/* Uursoort / project / opmerking */}
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <div className="w-full sm:w-32"><Keuze value={r.uursoortId ?? ""} onChange={(w) => zet(r, { uursoortId: w || undefined })} size="rij" opties={usOpties} title="Uursoort" /></div>
                    <div className="w-full sm:w-32"><Keuze value={r.projectId ?? ""} onChange={(w) => zet(r, { projectId: w || undefined })} size="rij" opties={projOpties} title="Project" /></div>
                    <input value={r.notitie ?? ""} onChange={(e) => zet(r, { notitie: e.target.value })} placeholder="Opmerking…" className={veld + " w-full min-w-0 flex-1 sm:min-w-[7rem]"} />
                  </div>

                  {/* Acties — alleen op desktop (op mobiel staan ze bovenaan de kaart) */}
                  <div className="hidden items-center justify-end gap-0.5 sm:flex">
                    {idx === dr.length - 1 && (
                      <button type="button" onClick={() => maakRegel(iso, { begin: r.eind ?? STANDAARD_BEGIN, eind: eindNa(r.eind ?? STANDAARD_BEGIN, STANDAARD_DAG, 0), pauze: 0 })} title="Extra periode op deze dag" className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 hover:text-brand-600"><Plus className="h-4 w-4" /></button>
                    )}
                    <button type="button" onClick={() => deleteUren(r.id)} title="Periode verwijderen" className="rounded-lg p-1.5 text-red-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between border-t border-ink-200 bg-ink-50/60 px-5 py-3 text-sm">
        <span className="font-bold text-ink-900">Totaal week</span>
        <span className="font-bold text-ink-900">{uurTekst(weekTotaal)} u</span>
      </div>
    </Card>
  );
}

export function Urenstaat() {
  const { users, bedrijf, updateBedrijf, urenstaat, verlof, currentUser, addUren, updateUren, deleteUren, syncKlaar } = useApp();
  const { navigeer } = useNav();
  const [weekISO, setWeekISO] = useState(() => toISO(maandagVan(new Date())));
  const [modus, setModus] = useState<"lijst" | "uursoorten">("lijst");
  const [weergave, setWeergave] = useState<"rooster" | "lijst">("rooster"); // rooster = weekrooster per medewerker; lijst = platte tabel (Iedereen)
  const [vraagVullen, setVraagVullen] = useState(false); // bevestiging vóór de week volgens contract te vullen
  const [filterPersoon, setFilterPersoon] = useState(() => [...users].sort((a, b) => a.naam.localeCompare(b.naam, "nl"))[0]?.id ?? ""); // standaard één medewerker; "" = iedereen
  const [filterProject, setFilterProject] = useState(""); // "" = alle projecten

  const weekDate = new Date(weekISO + "T00:00:00");
  const weekEinde = new Date(weekDate); weekEinde.setDate(weekEinde.getDate() + 6);
  const weekEindISO = toISO(weekEinde);

  // LET OP: alle hooks staan bewust vóór de early returns hieronder. Stond een useMemo eronder,
  // dan sloeg de "Uursoorten"-knop (die vroeg returnt) hem over en crashte React met
  // "Rendered fewer hooks than expected" — een wit scherm i.p.v. de pagina.
  const weekRegels = useMemo(() => urenstaat.filter((r) => r.datum >= weekISO && r.datum <= weekEindISO), [urenstaat, weekISO, weekEindISO]);
  const rijen = useMemo(() => {
    const naam = (id: string) => users.find((u) => u.id === id)?.naam ?? "Onbekend";
    return weekRegels
      .filter((r) => !filterPersoon || r.medewerkerId === filterPersoon)
      .filter((r) => regelPastBijProject(r.projectId, filterProject))
      .sort((a, b) => a.datum.localeCompare(b.datum) || (a.begin ?? "").localeCompare(b.begin ?? "") || naam(a.medewerkerId).localeCompare(naam(b.medewerkerId), "nl"));
  }, [weekRegels, filterPersoon, filterProject, users]);

  // Alle weken om uit te kiezen: elke week waar uren in staan, plus deze week, plus een halfjaar terug
  // en een maand vooruit. Deze hook staat bewust vóór de early returns (Uursoorten/geen-toegang),
  // anders wordt hij bij die returns overgeslagen → "Rendered fewer hooks than expected" (wit scherm).
  const weekOpties = useMemo(() => {
    const nu = toISO(maandagVan(new Date()));
    const perWeek = new Map<string, number>();
    for (const r of urenstaat) {
      if (!r.datum) continue;
      const w = toISO(maandagVan(new Date(r.datum + "T00:00:00")));
      perWeek.set(w, (perWeek.get(w) ?? 0) + (Number(r.uren) || 0));
    }
    const weken = new Set<string>([nu, weekISO, ...perWeek.keys()]);
    for (let i = -26; i <= 4; i++) {
      const d = new Date(nu + "T00:00:00"); d.setDate(d.getDate() + i * 7);
      weken.add(toISO(d));
    }
    return [...weken].sort().reverse().map((w) => {
      const u = perWeek.get(w) ?? 0;
      const d = new Date(w + "T00:00:00");
      const dezeWeek = w === nu;
      return {
        waarde: w,
        label: `Week ${weekNr(d)}${dezeWeek ? " · deze week" : ""}`,
        sublabel: weekBereik(w),
        badge: u > 0
          ? { tekst: `${uurTekst(u)} u`, tone: "green" as const }
          : { tekst: "leeg", tone: "slate" as const },
      };
    });
  }, [urenstaat, weekISO]);

  // ── De lopende week staat vanzelf volgens contract ingevuld ──────────────────────────────────
  // Deze hook MOET vóór de early returns staan (Uursoorten/geen-toegang), anders wordt hij bij die
  // returns overgeslagen → "Rendered fewer hooks than expected" (wit scherm). Daarom self-contained:
  // alle afgeleide waarden (medewerkers, contractregels) worden hier binnenin opgebouwd.
  // Voorwaarden: alleen de HUIDIGE week, alleen als die nog hélemaal leeg is, en alleen als de
  // gedeelde data binnen is (syncKlaar) — anders dubbele uren. Onthoud wélke week gevuld is.
  const gevuldeWeek = useRef<string | null>(null);
  useEffect(() => {
    const dezeWeekNu = toISO(maandagVan(new Date())) === weekISO;
    if (!dezeWeekNu || !syncKlaar || gevuldeWeek.current === weekISO) return;
    if (weekRegels.length > 0 || users.length === 0) return;
    gevuldeWeek.current = weekISO;
    const us = uursoortenVan(bedrijf);
    const wkStart = new Date(weekISO + "T00:00:00");
    for (const u of users) {
      let rest = u.contract?.uren != null ? u.contract.uren : STANDAARD_CONTRACT;
      for (let i = 0; i < 5 && rest > 0.01; i++) {
        const uren = Math.min(STANDAARD_DAG, rest);
        rest -= uren;
        const d = new Date(wkStart); d.setDate(d.getDate() + i);
        addUren({
          medewerkerId: u.id,
          datum: toISO(d),
          uursoortId: us[0]?.id,
          begin: STANDAARD_BEGIN,
          eind: eindNa(STANDAARD_BEGIN, uren, STANDAARD_PAUZE),
          pauze: STANDAARD_PAUZE,
          uren,
          notitie: "",
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncKlaar, weekISO, weekRegels.length, users.length]);

  if (!currentUser) return null;
  const isLeiding = currentUser.rol === "eigenaar" || currentUser.rol === "beheer" || currentUser.rol === "hr";
  if (!isLeiding) return <Card className="p-8 text-center text-sm text-ink-500">De urenstaat is alleen voor de boekhouding/leiding.</Card>;
  if (modus === "uursoorten") return <UursoortBeheer bedrijf={bedrijf} updateBedrijf={updateBedrijf} onKlaar={() => setModus("lijst")} />;

  const verschuif = (dagen: number) => { const d = new Date(weekDate); d.setDate(d.getDate() + dagen); setWeekISO(toISO(maandagVan(d))); };
  const dezeWeek = toISO(maandagVan(new Date())) === weekISO;
  const weekLabel = `${weekDate.toLocaleDateString("nl-NL", { day: "numeric", month: "short" })} – ${weekEinde.toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric" })}`;

  // Alle weken om uit te kiezen: elke week waar uren in staan, plus deze week, plus een halfjaar terug
  // en een maand vooruit — zo kun je ook naar een week springen waar nog niets in staat. Nieuwste
  // bovenaan, met het totaal erbij zodat je in één oogopslag ziet waar nog werk ligt. Niet te ver
  // vooruit: dan staat de lopende week (waar je meestal moet zijn) meteen bovenaan in beeld.
  const medewerkers = [...users].sort((a, b) => a.naam.localeCompare(b.naam, "nl"));
  const gekozenMedewerker = medewerkers.find((u) => u.id === filterPersoon) ?? null;
  const roosterActief = weergave === "rooster" && !!gekozenMedewerker; // rooster kan alleen per medewerker
  // Regels van de gekozen medewerker deze week (alle projecten) + de week ervoor, voor het weekrooster.
  const vorigeMaandagISO = (() => { const d = new Date(weekDate); d.setDate(d.getDate() - 7); return toISO(d); })();
  const roosterRegels = gekozenMedewerker ? weekRegels.filter((r) => r.medewerkerId === filterPersoon) : [];
  const vorigeWeekRegels = gekozenMedewerker
    ? urenstaat.filter((r) => r.medewerkerId === filterPersoon && r.datum >= vorigeMaandagISO && r.datum < weekISO)
    : [];
  const uursoorten = uursoortenVan(bedrijf);
  const urenVanPersoon = (id: string) => weekRegels.filter((r) => r.medewerkerId === id).reduce((s, r) => s + (Number(r.uren) || 0), 0);
  // Uren per project, binnen de medewerker die je nu bekijkt (of iedereen).
  const urenVanProject = (filter: string) =>
    weekRegels
      .filter((r) => !filterPersoon || r.medewerkerId === filterPersoon)
      .filter((r) => regelPastBijProject(r.projectId, filter))
      .reduce((s, r) => s + (Number(r.uren) || 0), 0);
  const totaalUren = rijen.reduce((s, r) => s + (Number(r.uren) || 0), 0);
  const weekTotaalIedereen = weekRegels.reduce((s, r) => s + (Number(r.uren) || 0), 0);

  // Overzicht: wie is deze week compleet volgens zijn contract, wie is begonnen maar nog niet
  // compleet, en wie staat nog op nul? Die middengroep is belangrijk: iemand met 24 van de 40 uur
  // ziet er anders "klaar" uit terwijl er nog 2 dagen ontbreken.
  const statusVan = (u: User): "leeg" | "deels" | "klaar" => {
    const n = urenVanPersoon(u.id);
    if (n <= 0) return "leeg";
    return n + 0.01 >= contractUren(u) ? "klaar" : "deels";
  };
  const klaarLijst = medewerkers.filter((u) => statusVan(u) === "klaar");
  const deelsLijst = medewerkers.filter((u) => statusVan(u) === "deels");
  const teDoenLijst = medewerkers.filter((u) => statusVan(u) === "leeg");
  const pctKlaar = medewerkers.length ? Math.round((klaarLijst.length / medewerkers.length) * 100) : 0;
  // Springt naar de volgende die nog niet compleet is (leeg óf te weinig uren).
  const nogNodig = medewerkers.filter((u) => statusVan(u) !== "klaar");
  const volgendeOnaf = () => {
    const i = medewerkers.findIndex((u) => u.id === filterPersoon);
    const volgorde = [...medewerkers.slice(i + 1), ...medewerkers.slice(0, Math.max(0, i + 1))];
    const v = volgorde.find((u) => statusVan(u) !== "klaar");
    if (v) setFilterPersoon(v.id);
  };

  // Vult de week volgens het contract: volle dagen van 8 uur vanaf maandag, de rest op de laatste dag.
  // 40 u → ma t/m vr 09:00–17:30. 32 u → ma t/m do. 36 u → 4 volle dagen + een halve vrijdag.
  // Bewust alleen ma t/m vr (i < 5): weekendwerk is een uitzondering en zet je er zelf bij.
  const contractRegels = (u: User): Omit<Urenregel, "id">[] => {
    let rest = contractUren(u);
    const uit: Omit<Urenregel, "id">[] = [];
    for (let i = 0; i < 5 && rest > 0.01; i++) {
      const uren = Math.min(STANDAARD_DAG, rest);
      rest -= uren;
      const d = new Date(weekDate); d.setDate(d.getDate() + i);
      uit.push({
        medewerkerId: u.id,
        datum: toISO(d),
        uursoortId: uursoorten[0]?.id,
        begin: STANDAARD_BEGIN,
        eind: eindNa(STANDAARD_BEGIN, uren, STANDAARD_PAUZE),
        pauze: STANDAARD_PAUZE,
        uren,
        notitie: "",
      });
    }
    return uit;
  };
  // Alleen wie nog niets heeft staan krijgt regels — zo kan dit nooit dubbele uren opleveren.
  const vulWeekVolgensContract = () => {
    for (const u of teDoenLijst) for (const r of contractRegels(u)) addUren(r);
    setVraagVullen(false);
  };

  const contractTotaal = teDoenLijst.reduce((s, u) => s + contractUren(u), 0);

  // Tijden/pauze wijzigen → totaal automatisch herberekenen (handmatig overschrijven blijft mogelijk).
  const zet = (r: Urenregel, patch: Partial<Urenregel>) => {
    const n = { ...r, ...patch };
    if ("begin" in patch || "eind" in patch || "pauze" in patch) {
      const berekend = berekenUren(n.begin, n.eind, n.pauze);
      if (berekend !== null) patch = { ...patch, uren: berekend };
    }
    updateUren(r.id, patch);
  };
  const nieuweRegel = () => {
    const laatste = rijen[rijen.length - 1];
    addUren({
      medewerkerId: filterPersoon || laatste?.medewerkerId || medewerkers[0]?.id || "",
      datum: laatste?.datum ?? (dezeWeek ? toISO(new Date()) : weekISO),
      uursoortId: laatste?.uursoortId ?? uursoorten[0]?.id,
      projectId: laatste?.projectId,
      begin: STANDAARD_BEGIN,
      eind: STANDAARD_EIND,
      pauze: STANDAARD_PAUZE,
      uren: berekenUren(STANDAARD_BEGIN, STANDAARD_EIND, STANDAARD_PAUZE) ?? 0,
      notitie: "",
    });
  };
  const dupliceer = (r: Urenregel) => { const { id: _id, ...rest } = r; void _id; addUren({ ...rest }); };

  // Weekend: standaard werken we ma t/m vr, dus zaterdag/zondag zet je er zelf bij als het een keer nodig is.
  const voegDagToe = (dagOffset: number) => {
    const d = new Date(weekDate); d.setDate(d.getDate() + dagOffset);
    addUren({
      medewerkerId: filterPersoon || medewerkers[0]?.id || "",
      datum: toISO(d),
      uursoortId: rijen[rijen.length - 1]?.uursoortId ?? uursoorten[0]?.id,
      projectId: rijen[rijen.length - 1]?.projectId,
      begin: STANDAARD_BEGIN,
      eind: STANDAARD_EIND,
      pauze: STANDAARD_PAUZE,
      uren: berekenUren(STANDAARD_BEGIN, STANDAARD_EIND, STANDAARD_PAUZE) ?? 0,
      notitie: "",
    });
  };

  // Excel-export. heleTeam=true → álle medewerkers met uren deze week (negeert de persoon/project-
  // filter); anders wat je nu op het scherm ziet (rijen). Zo maak je in één klik een teambrede urenstaat.
  const exporteerNaarExcel = (heleTeam = false) => {
    const bron = heleTeam ? weekRegels : rijen;
    const personen = medewerkers
      .map((u) => ({ u, regels: bron.filter((r) => r.medewerkerId === u.id).slice().sort((a, b) => a.datum.localeCompare(b.datum) || (a.begin ?? "").localeCompare(b.begin ?? "")) }))
      .filter((x) => x.regels.length > 0)
      .map(({ u, regels }) => ({
        naam: u.naam,
        functie: u.functie ?? "",
        persnr: "",
        regels: regels.map((r) => ({
          datum: r.datum,
          dag: DAGNAAM[new Date(r.datum + "T00:00:00").getDay()],
          uursoort: uursoorten.find((x) => x.id === r.uursoortId)?.label ?? "",
          project: projectNaam(r.projectId),
          begin: r.begin ?? "",
          eind: r.eind ?? "",
          pauze: r.pauze ?? 0,
          uren: Number(r.uren) || 0,
          notitie: r.notitie ?? "",
          feestdag: feestdagNaam(r.datum) ?? "",
          verlof: verlof.find((v) => v.medewerkerId === u.id && v.status === "Goedgekeurd" && v.van <= r.datum && v.tot >= r.datum)?.type ?? "",
        })),
      }));
    // Bestandsnaam: hele team → "… Team"; precies één medewerker → diens naam erachter; anders "Team".
    const enkeleNaam = personen.length === 1 ? personen[0].naam : null;
    const wie = heleTeam ? "Team" : (enkeleNaam ?? "Team");
    exporteerUrenstaat({
      bedrijfsnaam: bedrijf.naam,
      weekNr: weekNr(weekDate),
      jaar: weekDate.getFullYear(),
      periodeLabel: weekLabel,
      opsteller: currentUser.naam,
      bestandsnaam: `Urenstaat Week ${weekNr(weekDate)} - ${wie}`,
      personen,
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-ink-900">Urenstaat</h2>
          <p className="text-sm text-ink-500">Eén regel per gewerkte periode: wie, welke uursoort, welke dag en van hoe laat tot hoe laat. Het totaal rekent zichzelf uit (eind − begin − pauze).</p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:shrink-0">
          <button type="button" onClick={() => setModus("uursoorten")} className="inline-flex items-center gap-2 rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50">
            <SlidersHorizontal className="h-4 w-4 text-ink-500" /> Uursoorten
          </button>
          <button type="button" onClick={() => exporteerNaarExcel(false)} disabled={rijen.length === 0} className="inline-flex items-center gap-2 rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50 disabled:opacity-40">
            <FileSpreadsheet className="h-4 w-4 text-green-600" /> Excel (weergave)
          </button>
          <button type="button" onClick={() => exporteerNaarExcel(true)} disabled={weekRegels.length === 0} title="Urenstaat van alle medewerkers met uren deze week" className="inline-flex items-center gap-2 rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50 disabled:opacity-40">
            <Users2 className="h-4 w-4 text-brand-600" /> Excel hele team
          </button>
          <button type="button" onClick={() => navigeer("loonstroken", { loonWeek: weekISO })} className="inline-flex items-center gap-2 rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50">
            <Wallet className="h-4 w-4 text-ink-500" /> Loonstroken maken
          </button>
        </div>
      </div>

      {/* Week-navigatie + medewerker kiezen */}
      <Card className="space-y-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => verschuif(-7)} className="inline-flex items-center gap-1 rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm font-semibold text-ink-700 hover:bg-ink-50"><ChevronLeft className="h-4 w-4" /> Vorige</button>
          {/* Klik op de week → alle weken op een rij (met zoekveld: typ "29" of "jul"). */}
          <div className="flex min-w-0 flex-1 flex-col items-center px-2 text-center">
            <Keuze
              value={weekISO}
              onChange={setWeekISO}
              opties={weekOpties}
              knopLabel={`Week ${weekNr(weekDate)} · ${weekDate.getFullYear()}`}
              altijdZoeken
              menuMin={380}
              title="Kies een week"
              className="!w-auto !gap-1 !border-transparent !bg-transparent !px-2 !py-0.5 !font-bold !text-ink-900 hover:!bg-ink-100"
            />
            <span className="text-xs text-ink-500">{weekLabel}</span>
          </div>
          <button type="button" onClick={() => verschuif(7)} className="inline-flex items-center gap-1 rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm font-semibold text-ink-700 hover:bg-ink-50">Volgende <ChevronRight className="h-4 w-4" /></button>
          {!dezeWeek && <button type="button" onClick={() => setWeekISO(toISO(maandagVan(new Date())))} className="rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700">Deze week</button>}
        </div>

        <div className="space-y-2.5 border-t border-ink-100 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="shrink-0 text-sm font-semibold text-ink-600">Kies een medewerker:</span>
            <div className="w-full sm:w-80">
              <MedewerkerKiezer medewerkers={medewerkers} waarde={filterPersoon} onKies={setFilterPersoon} urenVan={urenVanPersoon} contractVan={contractUren} statusVan={statusVan} totaalIedereen={weekTotaalIedereen} />
            </div>
            {nogNodig.length > 0 && (
              <button type="button" onClick={volgendeOnaf} title="Spring naar de volgende medewerker die nog niet compleet is" className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-2.5 py-2 text-xs font-semibold text-ink-600 hover:bg-ink-50">
                Volgende onaf <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
            <span className="ml-auto shrink-0 text-sm font-semibold text-ink-500">
              Totaal: <span className="text-ink-900">{uurTekst(totaalUren)} u</span>
            </span>
          </div>

          {/* Klik een project aan om alleen die uren te zien. De uren van de gekozen medewerker
              staan er meteen bij, dus je ziet in een oogopslag hoe zijn week verdeeld is. */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 shrink-0 text-sm font-semibold text-ink-600">Project:</span>
            {PROJECT_FILTERS.map((c) => {
              const aan = filterProject === c.id;
              const n = urenVanProject(c.id);
              return (
                <button
                  key={c.id || "alle"}
                  type="button"
                  onClick={() => setFilterProject(c.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${aan ? "bg-brand-600 text-white" : "border border-ink-200 bg-white text-ink-600 hover:bg-ink-50"}`}
                >
                  {c.naam}
                  <span className={aan ? "text-white/70" : "text-ink-400"}>{n > 0 ? `${uurTekst(n)} u` : "—"}</span>
                </button>
              );
            })}
          </div>

          {/* Overzicht: hoeveel medewerkers heb je al gehad, en hoeveel moeten er nog? */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
              <span className="font-semibold text-ink-600">{klaarLijst.length} van de {medewerkers.length} medewerkers compleet volgens contract</span>
              <span className="flex items-center gap-2">
                {deelsLijst.length > 0 && <span className="font-semibold text-amber-600">{deelsLijst.length} niet compleet</span>}
                {teDoenLijst.length > 0 && <span className="text-ink-400">{teDoenLijst.length} nog te doen</span>}
                {nogNodig.length === 0 && <span className="font-semibold text-green-600">iedereen is klaar</span>}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink-100">
              <div className="h-full rounded-full bg-green-500 transition-all" style={{ width: `${pctKlaar}%` }} />
            </div>
          </div>

          {/* Hele week in één klik volgens contract. Alleen wie nog niets heeft staan wordt gevuld. */}
          {teDoenLijst.length > 0 && (
            <button
              type="button"
              onClick={() => setVraagVullen(true)}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-sm font-bold text-brand-700 transition-colors hover:bg-brand-100"
            >
              <CalendarCheck className="h-4 w-4" />
              Vul week {weekNr(weekDate)} volgens contract
              <span className="font-semibold text-brand-600/70">· {teDoenLijst.length} {teDoenLijst.length === 1 ? "medewerker" : "medewerkers"}, {uurTekst(contractTotaal)} u</span>
            </button>
          )}
        </div>
      </Card>

      {/* Weergave-schakelaar: weekrooster (per medewerker) of de platte lijst (iedereen) */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl border border-ink-200 bg-white p-0.5">
          <button
            type="button"
            onClick={() => setWeergave("rooster")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${weergave === "rooster" ? "bg-brand-600 text-white" : "text-ink-600 hover:bg-ink-50"}`}
          >
            <CalendarCheck className="h-3.5 w-3.5" /> Weekrooster
          </button>
          <button
            type="button"
            onClick={() => setWeergave("lijst")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${weergave === "lijst" ? "bg-brand-600 text-white" : "text-ink-600 hover:bg-ink-50"}`}
          >
            <Users2 className="h-3.5 w-3.5" /> Iedereen (lijst)
          </button>
        </div>
        {weergave === "rooster" && !gekozenMedewerker && (
          <span className="text-xs text-amber-600">Kies hierboven één medewerker voor het weekrooster.</span>
        )}
      </div>

      {roosterActief && gekozenMedewerker ? (
        <WeekRooster
          weekDate={weekDate}
          medewerker={gekozenMedewerker}
          regels={roosterRegels}
          vorigeWeekRegels={vorigeWeekRegels}
          uursoorten={uursoorten}
          verlof={verlof}
          addUren={addUren}
          updateUren={updateUren}
          deleteUren={deleteUren}
          zet={zet}
        />
      ) : (
      /* Werk periodes — platte lijst (iedereen, of terugval als er geen medewerker gekozen is) */
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 bg-ink-50/60 px-5 py-3">
          <Clock className="h-4 w-4 text-brand-600" />
          <h3 className="text-sm font-bold text-ink-900">Werk periodes</h3>
          <span className="rounded-full bg-ink-100 px-2 py-0.5 text-xs font-medium text-ink-500">{rijen.length}</span>
        </div>

        {rijen.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-ink-400">Nog geen uren in week {weekNr(weekDate)}. Voeg hieronder een regel toe.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-ink-100 bg-ink-50/40 text-xs font-semibold text-ink-500">
                  <th className="px-3 py-2.5 text-left">Medewerker</th>
                  <th className="px-3 py-2.5 text-left">Uursoort</th>
                  <th className="px-3 py-2.5 text-left">Project</th>
                  <th className="px-3 py-2.5 text-left">Datum</th>
                  <th className="px-3 py-2.5 text-left">Begintijd</th>
                  <th className="px-3 py-2.5 text-left">Eindtijd</th>
                  <th className="px-3 py-2.5 text-left">Pauze</th>
                  <th className="px-3 py-2.5 text-left">Totaal</th>
                  <th className="px-3 py-2.5 text-left">Opmerking</th>
                  <th className="px-2 py-2.5"><span className="sr-only">Acties</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-50">
                {rijen.map((r) => {
                  const fd = feestdagNaam(r.datum);
                  const vrij = verlof.find((v) => v.medewerkerId === r.medewerkerId && v.status === "Goedgekeurd" && v.van <= r.datum && v.tot >= r.datum);
                  return (
                    <tr key={r.id} className={`align-top hover:bg-ink-50/40 ${fd || vrij ? "bg-amber-50/40" : ""}`}>
                      <td className="w-48 px-3 py-2">
                        <Keuze value={r.medewerkerId} onChange={(w) => zet(r, { medewerkerId: w })} altijdZoeken size="rij" opties={medewerkers.map((u) => ({ waarde: u.id, label: u.naam }))} title="Medewerker" />
                      </td>
                      <td className="w-52 px-3 py-2">
                        <Keuze value={r.uursoortId ?? ""} onChange={(w) => zet(r, { uursoortId: w || undefined })} altijdZoeken size="rij" opties={[{ waarde: "", label: "—" }, ...uursoorten.map((u) => ({ waarde: u.id, label: uursoortLabel(u) }))]} title="Uursoort" />
                      </td>
                      <td className="w-44 px-3 py-2">
                        <Keuze value={r.projectId ?? ""} onChange={(w) => zet(r, { projectId: w || undefined })} altijdZoeken size="rij" opties={[{ waarde: "", label: "Algemeen" }, ...WERK_CATEGORIEEN.map((c) => ({ waarde: c.id, label: c.naam }))]} title="Project / onderdeel" />
                      </td>
                      <td className="w-40 px-3 py-2">
                        <DatumKiezer value={r.datum} onChange={(iso) => zet(r, { datum: iso })} compact />
                        <span className="mt-0.5 block text-[11px] text-ink-400">{DAGNAAM[new Date(r.datum + "T00:00:00").getDay()]}{fd ? ` · ${fd}` : ""}{vrij ? ` · ${vrij.type}` : ""}</span>
                      </td>
                      <td className="w-28 px-3 py-2"><TijdKiezer value={r.begin ?? ""} onChange={(t) => zet(r, { begin: t })} size="rij" placeholder="--:--" title="Begintijd" /></td>
                      <td className="w-28 px-3 py-2"><TijdKiezer value={r.eind ?? ""} onChange={(t) => zet(r, { eind: t })} size="rij" placeholder="--:--" title="Eindtijd" /></td>
                      <td className="w-24 px-3 py-2">
                        <input inputMode="numeric" value={r.pauze ?? 0} onChange={(e) => { const n = parseInt(e.target.value.replace(/\D/g, ""), 10); zet(r, { pauze: Number.isFinite(n) ? n : 0 }); }} aria-label="Pauze in minuten" className={veld} />
                        <span className="mt-0.5 block text-[11px] text-ink-400">min</span>
                      </td>
                      <td className="w-24 px-3 py-2">
                        <input
                          inputMode="decimal"
                          value={uurTekst(Number(r.uren) || 0)}
                          onChange={(e) => { const n = parseFloat(e.target.value.replace(",", ".")); updateUren(r.id, { uren: Number.isFinite(n) && n >= 0 ? n : 0 }); }}
                          aria-label="Totaal uren"
                          className={veld + " bg-ink-50 font-semibold"}
                        />
                        <span className="mt-0.5 block text-[11px] text-ink-400">{klok(Number(r.uren) || 0)}</span>
                      </td>
                      <td className="min-w-[12rem] px-3 py-2">
                        <input value={r.notitie ?? ""} onChange={(e) => zet(r, { notitie: e.target.value })} placeholder="Opmerking…" className={veld} />
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={() => dupliceer(r)} title="Regel dupliceren" className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 hover:text-brand-600"><Copy className="h-4 w-4" /></button>
                          <button type="button" onClick={() => deleteUren(r.id)} title="Regel verwijderen" className="rounded-lg p-1.5 text-red-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-ink-200 bg-ink-50/60 text-sm">
                  <td className="px-3 py-2.5 font-bold text-ink-900" colSpan={7}>Totaal week {weekNr(weekDate)}</td>
                  <td className="px-3 py-2.5 font-bold text-ink-900">{uurTekst(totaalUren)} u</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-ink-100 px-5 py-3">
          <button type="button" onClick={nieuweRegel} className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700"><Plus className="h-4 w-4" /> Toevoegen</button>
          {/* Standaard is de week ma t/m vr; een weekenddag zet je er hiermee los bij. */}
          {WEEKEND.map((w) => (
            <button
              key={w.offset}
              type="button"
              onClick={() => voegDagToe(w.offset)}
              title={`Voeg een regel voor ${w.naam.toLowerCase()} toe`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-3 py-2 text-xs font-semibold text-ink-600 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
            >
              <Plus className="h-3.5 w-3.5" /> {w.naam}
            </button>
          ))}
          <span className="text-xs text-ink-400">De lopende week staat vanzelf op ma t/m vr, {STANDAARD_BEGIN}–{STANDAARD_EIND} met {STANDAARD_PAUZE} min pauze; alles blijft aanpasbaar. Wijzigingen worden meteen opgeslagen en gedeeld met het team.</span>
        </div>
      </Card>

      )}

      <p className="text-xs text-ink-400">Het totaal wordt berekend uit begintijd − eindtijd − pauze; je kunt het altijd handmatig overschrijven. Feestdagen en goedgekeurd verlof worden bij de datum getoond. Contracturen stel je per persoon in bij <span className="font-semibold text-ink-500">Medewerkers</span>; staat er niets, dan rekenen we met {STANDAARD_CONTRACT} uur.</p>

      <Bevestig
        open={vraagVullen}
        titel={`Week ${weekNr(weekDate)} volgens contract vullen`}
        tekst={`${teDoenLijst.length} ${teDoenLijst.length === 1 ? "medewerker heeft" : "medewerkers hebben"} nog geen uren deze week. Ze krijgen elk hun contracturen op ma t/m vr (${STANDAARD_BEGIN}–${STANDAARD_EIND}, ${STANDAARD_PAUZE} min pauze), samen ${uurTekst(contractTotaal)} uur. Wie al uren heeft, blijft ongemoeid. Je kunt daarna alles gewoon aanpassen.`}
        bevestigLabel="Week vullen"
        bevestigTone="brand"
        onBevestig={vulWeekVolgensContract}
        onAnnuleer={() => setVraagVullen(false)}
      />
    </div>
  );
}
