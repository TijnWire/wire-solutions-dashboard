import { bekendeOpdrachtgevers } from "../lib/pvStaten";
import { BlancoBerekening, blancoTotaal } from "../components/BlancoBerekening";
import { NieuwKnop, ExcelKnop } from "../components/GroteKnop";
import { pdLabel } from "../lib/pd";
import { DocumentKnop } from "../components/DocumentKnop";
import { exporteerDocumentenExcel } from "../lib/excel";
import { PaginaIcoon } from "../components/PaginaIcoon";
import { pdTekst } from "../lib/pd";
import { useState, useEffect, Fragment, useRef } from "react";
import {
  Plus,
  ArrowLeft,
  MapPin,
  Building2,
  Home,
  AlertTriangle,
  Route,
  Trash2,
  MessageSquare,
  ChevronDown,
  ChevronRight,
  X,
  Mailbox,
  Check,
  CheckSquare,
  Square,
  RotateCcw,
  UserPlus,
  CalendarClock,
  Wand2,
  Mail,
  Receipt,
} from "lucide-react";
import { Navigation, ExternalLink, FileUp, Folder, Pencil, Send, CheckCircle2, Archive, Calculator } from "lucide-react";
import { useProjectFilter } from "../components/ProjectFilter";
import { WerkTabs } from "../components/WerkTabs";
import { useApp } from "../store/AppContext";
import { useNav } from "../store/NavContext";
import { Keuze } from "../components/Keuze";
import { Card, Badge, Bevestig } from "../components/ui";
import { PdVeld, pdWaarde } from "../components/PdVeld";
import { WerknemerKiezer } from "../components/WerknemerKiezer";
import { BestandScanModal } from "../components/BestandScanModal";
import { DatumKiezer } from "../components/DatumKiezer";
import { afleidRegio } from "../lib/regio";
import { scrollNaarBoven } from "../lib/scroll";
import { bevestigingsMail, maakConceptFactuurVanRonde } from "../lib/brievenFlow";
import {
  looproute,
  ontbrekendeNummers,
  maakReeks,
  nieuwAdres,
  googleMapsRouteDelen,
  googleMapsAdresUrl,
  adresVolledig,
  googleMapsRouteVanTeksten,
  stratenVanafRotterdam,
} from "../lib/brieven";
import {
  BRIEF_STATUSSEN,
  TAUW_STATUS_VOLGORDE,
  TAUW_STATUS_LABEL,
  type Adres,
  type Brievenronde,
  type BriefStatus,
  type TauwStatus,
} from "../lib/types";
import { isToegewezen, toegewezenIds, toewijzingPatch } from "../lib/toewijzing";

// ── Levenscyclus (zelfde stappen als TAUW) ──
const STATUS_TONE: Record<TauwStatus, string> = { nieuw: "slate", toegewezen: "amber", ter_controle: "indigo", gecontroleerd: "green", verstuurd: "green" };
// Brieven-rondes worden handmatig aangemaakt i.p.v. geïmporteerd — alleen de eerste stap krijgt een eigen woord.
const STATUS_LABEL: Record<TauwStatus, string> = { ...TAUW_STATUS_LABEL, nieuw: "Aangemaakt" };
const knopKlein = "inline-flex items-center gap-1.5 rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-semibold text-ink-700 hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-40";
const knopPrimair = "inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-40";
const datumKort = (iso: string) => { const d = iso.slice(0, 10).split("-"); return d.length === 3 ? `${d[2]}-${d[1]}-${d[0]}` : iso; };
function vandaagISO(): string { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; }

const statusDot: Record<BriefStatus, string> = {
  "Te doen": "bg-ink-300",
  Gegooid: "bg-green-500",
  Blanco: "bg-amber-500",
  "Niet thuis": "bg-red-500",
};
// De kleur van de tekst in de keuzelijst. Zelfde betekenis als het bolletje, maar dan leesbaar op
// afstand: groen is gedaan, oranje is blanco, rood is niemand thuis.
const statusTekst: Record<BriefStatus, string> = {
  "Te doen": "text-ink-500",
  Gegooid: "text-green-700",
  Blanco: "text-amber-700",
  "Niet thuis": "text-red-700",
};
const statusRand: Record<BriefStatus, string> = {
  "Te doen": "border-l-ink-200",
  Gegooid: "border-l-green-500",
  Blanco: "border-l-amber-500",
  "Niet thuis": "border-l-red-500",
};

function adresLabel(a: Adres) {
  return `${a.huisnummer}${a.toevoeging ? "-" + a.toevoeging : ""}`;
}

// ── Eén adres in de looproute ──
function AdresRij({
  adres,
  stap,
  navigeerUrl,
  vergrendeld = false,
  geselecteerd = false,
  onToggleSelectie,
  onUpdate,
  onVerwijder,
}: {
  adres: Adres;
  stap: number;
  navigeerUrl: string;
  vergrendeld?: boolean;
  geselecteerd?: boolean;
  onToggleSelectie?: () => void;
  onUpdate: (patch: Partial<Adres>) => void;
  onVerwijder: () => void;
}) {
  const [open, setOpen] = useState(false);
  const isBedrijf = adres.type === "bedrijf";

  return (
    <div className={`rounded-xl border border-l-4 border-ink-200 bg-white transition-colors ${statusRand[adres.status]} ${
      geselecteerd ? "bg-brand-50 ring-2 ring-brand-300" : ""}`}>
      <div
        className={`flex flex-wrap items-center gap-2 p-3 sm:gap-3 ${onToggleSelectie ? "cursor-pointer" : ""}`}
        onClick={onToggleSelectie ? () => onToggleSelectie() : undefined}
        role={onToggleSelectie ? "button" : undefined}
        tabIndex={onToggleSelectie ? 0 : undefined}
        onKeyDown={onToggleSelectie ? (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); onToggleSelectie(); } } : undefined}
        aria-pressed={onToggleSelectie ? !!geselecteerd : undefined}
      >
        {onToggleSelectie && (
          <input type="checkbox" checked={geselecteerd} onChange={onToggleSelectie} onClick={(e) => e.stopPropagation()} aria-label={`Selecteer ${adresLabel(adres)}`} className="h-4 w-4 shrink-0 rounded border-ink-300 text-brand-600 focus:ring-brand-200" />
        )}
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink-100 text-xs font-bold text-ink-600">
          {stap}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-ink-900">{adresLabel(adres)}</span>
            {isBedrijf && (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700 ring-1 ring-inset ring-brand-200">
                <Building2 className="h-3 w-3" />
                Persoonlijk afgeven
              </span>
            )}
          </div>
        </div>

        <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto" onClick={(e) => e.stopPropagation()}>
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${statusDot[adres.status]}`} />
          <div className="min-w-0 flex-1 sm:w-32 sm:flex-none"><Keuze value={adres.status} onChange={(w) => onUpdate({ status: w as BriefStatus })} opties={BRIEF_STATUSSEN.map((s) => ({ waarde: s, label: s, kleur: statusDot[s], tekstKleur: statusTekst[s] }))} disabled={vergrendeld} size="sm" title="Status van dit adres" /></div>
          <a
            href={navigeerUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 hover:text-brand-600"
            title="Navigeer naar dit adres"
          >
            <Navigation className="h-4 w-4" />
          </a>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className={`rounded-lg p-1.5 hover:bg-ink-100 ${
              adres.notitie ? "text-brand-600" : "text-ink-400"
            }`}
            title="Notitie / opties"
          >
            <MessageSquare className="h-4 w-4" />
            <ChevronDown className={`inline h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        </div>
      </div>

      {open && (
        <div className="space-y-3 border-t border-ink-100 p-3">
          <textarea
            value={adres.notitie}
            onChange={(e) => onUpdate({ notitie: e.target.value })}
            disabled={vergrendeld}
            placeholder="Notitie (bijv. brievenbus achterom, hond, etc.)"
            rows={2}
            className="w-full resize-none rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100 disabled:bg-ink-50"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={vergrendeld}
              onClick={() => onUpdate({ type: isBedrijf ? "woning" : "bedrijf" })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 px-3 py-1.5 text-xs font-medium text-ink-700 hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isBedrijf ? <Home className="h-3.5 w-3.5" /> : <Building2 className="h-3.5 w-3.5" />}
              {isBedrijf ? "Markeer als woning" : "Markeer als bedrijfspand"}
            </button>
            <button
              type="button"
              disabled={vergrendeld}
              onClick={() => onUpdate({ ontbreekt: true })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 px-3 py-1.5 text-xs font-medium text-ink-700 hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Huisnummer ontbreekt
            </button>
            <button
              type="button"
              disabled={vergrendeld}
              onClick={onVerwijder}
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-red-500 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Verwijderen
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Detail van één ronde ──
function RondeDetail({ ronde, onTerug }: { ronde: Brievenronde; onTerug: () => void }) {
  const { updateRonde, deleteRonde, currentUser, users, addFactuur, facturen } = useApp();
  const { navigeer } = useNav();
  const isLeiding = currentUser?.rol === "eigenaar" || currentUser?.rol === "beheer" || currentUser?.rol === "hr";
  const [toevoegenOpen, setToevoegenOpen] = useState(false);
  const [van, setVan] = useState("");
  const [tot, setTot] = useState("");
  const [kant, setKant] = useState<"alle" | "oneven" | "even">("alle");
  const [losNr, setLosNr] = useState("");
  const [losToev, setLosToev] = useState("");
  const [verwijder, setVerwijder] = useState(false);
  const [bevestigGereed, setBevestigGereed] = useState(false);
  const [selectie, setSelectie] = useState<Set<string>>(new Set());
  // Twee soorten werk in één map, en ze hoorden niet door elkaar te staan. De administratie —
  // vrijgeven, aanleveren ter controle, goedkeuren, naar de boekhouding — is van de beheerder en
  // gebeurt een paar keer per ronde. De adressenlijst is van degene die loopt en gebeurt de hele dag.
  // Die stond eerst onder een balk met vijf stappen die hem niet aangingen. Nu staat het uit elkaar,
  // en begin je altijd bij het werk.
  const [deel, setDeel] = useState<"werk" | "afhandeling">("werk");

  // Rol-gebaseerde levenscyclus (zelfde stappen als TAUW).
  const status = ronde.status;
  const ikBenToegewezen = !!currentUser && isToegewezen(ronde, currentUser.id);
  const magWerken = isLeiding || ikBenToegewezen;
  // Bewerken (adressen, reeksen, gaten melden) mag alleen zolang de ronde nog niet ter controle ligt.
  const bewerkbaar = magWerken && (status === "nieuw" || status === "toegewezen");
  const monteur = users.find((u) => u.id === ronde.toegewezenAan);
  const controleur = users.find((u) => u.id === ronde.gecontroleerdDoor);
  const nu = () => new Date().toISOString();
  const huidigIndex = TAUW_STATUS_VOLGORDE.indexOf(status);
  const teLaat = !!ronde.deadline && ronde.deadline < vandaagISO() && status !== "verstuurd";

  const adressen = ronde.adressen;
  // Buiten de bewerkbare fase is de ronde vergrendeld: adressen niet meer wijzigen (eerst heropenen).
  const setAdressen = (next: Adres[]) => {
    if (!bewerkbaar) return;
    updateRonde(ronde.id, { adressen: next });
  };

  // Levenscyclus-overgangen (rol-gebonden) — identiek aan TAUW/Saneren.
  const toewijzen = (ids: string[]) => { const p = toewijzingPatch(ids); updateRonde(ronde.id, { ...p, status: p.toegewezenAan ? "toegewezen" : "nieuw", toegewezenOp: p.toegewezenAan ? (ronde.toegewezenOp ?? nu()) : undefined }); };
  // Klaarmelden boekt de ronde meteen af. Wie een straat loopt gooit alles en tikt onderweg niets
  // aan — dertig huisnummers los aanvinken doet niemand. Bleef dat staan, dan ging de ronde ter
  // controle met negen adressen op "Te doen" en moest de beheerder gaan raden of die vergeten of
  // overgeslagen waren. Wat je zélf op blanco of niet thuis hebt gezet blijft staan: dat heb je
  // bewust vastgelegd, en dat is iets anders dan niet aangetikt.
  const naarControle = () => updateRonde(ronde.id, { adressen: alsGedaan(ronde.adressen), status: "ter_controle" });
  const terugNaarWerknemer = () => updateRonde(ronde.id, { status: "toegewezen", gecontroleerdDoor: undefined, gecontroleerdOp: undefined, verstuurdOp: undefined, boekhouding: undefined, doorgestuurdOp: undefined, gefactureerdOp: undefined });
  const goedkeuren = () => updateRonde(ronde.id, { status: "gecontroleerd", gecontroleerdDoor: currentUser?.id, gecontroleerdOp: nu() });
  // Afronden = klaar → meteen door naar de boekhouding (verschijnt bij Facturen + als melding).
  // Wat nog op "Te doen" staat wordt meteen afgegooid: de ronde is klaar, dus alle huisnummers
  // tellen mee voor de factuur — je hoeft ze niet eerst allemaal zelf aan te tikken.
  const afronden = () => updateRonde(ronde.id, { adressen: alsGedaan(ronde.adressen), status: "verstuurd", verstuurdOp: nu(), boekhouding: "te_factureren", doorgestuurdOp: nu() });

  // Concept-factuur aanmaken op basis van het aantal gegooide brieven (behoud van de oude werkstroom-stap).
  const maakFactuur = () => {
    const nummer = `${new Date().getFullYear()}-${String(facturen.length + 1).padStart(4, "0")}`;
    const id = addFactuur(maakConceptFactuurVanRonde(ronde, nummer, new Date().toISOString().slice(0, 10)));
    updateRonde(ronde.id, { factuurId: id });
    navigeer("facturen", { factuur: id });
  };

  const updateAdres = (id: string, patch: Partial<Adres>) =>
    setAdressen(adressen.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  const verwijderAdres = (id: string) => setAdressen(adressen.filter((a) => a.id !== id));

  const bestaat = (hnr: number, toev: string) =>
    adressen.some((a) => a.huisnummer === hnr && a.toevoeging === toev);

  const voegReeksToe = () => {
    const v = parseInt(van, 10);
    const t = parseInt(tot, 10);
    if (isNaN(v) || isNaN(t)) return;
    const nieuwe = maakReeks(v, t, kant).filter((a) => !bestaat(a.huisnummer, a.toevoeging));
    setAdressen([...adressen, ...nieuwe]);
    setVan("");
    setTot("");
  };

  const voegLosToe = () => {
    const n = parseInt(losNr, 10);
    if (isNaN(n) || bestaat(n, losToev.trim())) return;
    setAdressen([...adressen, nieuwAdres(n, losToev.trim())]);
    setLosNr("");
    setLosToev("");
  };

  const markeerOntbrekend = (hnr: number) => {
    if (bestaat(hnr, "")) {
      updateAdres(adressen.find((a) => a.huisnummer === hnr && a.toevoeging === "")!.id, {
        ontbreekt: true,
      });
    } else {
      setAdressen([...adressen, { ...nieuwAdres(hnr), ontbreekt: true }]);
    }
  };

  const route = looproute(adressen);
  // Selecteren + in één keer een status zetten (gegooid / blanco / niet thuis).
  const toggleSel = (id: string) => setSelectie((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allesGeselecteerd = route.length > 0 && route.every((a) => selectie.has(a.id));
  const toggleAlles = () => setSelectie(allesGeselecteerd ? new Set() : new Set(route.map((a) => a.id)));
  const bulkStatus = (s: BriefStatus) => { setAdressen(adressen.map((a) => (selectie.has(a.id) ? { ...a, status: s } : a))); setSelectie(new Set()); };
  const nogTeDoen = route.filter((a) => a.status !== "Gegooid" && a.status !== "Blanco");
  const mapsBron = nogTeDoen.length ? nogTeDoen : route;
  // Google Maps doet max. 10 stops, dus de looproute wordt automatisch in delen van 10 gesplitst.
  const routeDelen = googleMapsRouteDelen(ronde.straat, ronde.postcode, ronde.plaats, mapsBron);
  const gaten = ontbrekendeNummers(adressen);
  const bedrijven = adressen.filter((a) => a.type === "bedrijf" && !a.ontbreekt);
  const ontbrekend = adressen.filter((a) => a.ontbreekt);
  const teBezorgen = adressen.filter((a) => !a.ontbreekt);
  const gegooid = teBezorgen.filter((a) => a.status === "Gegooid").length;
  const pct = teBezorgen.length ? Math.round((gegooid / teBezorgen.length) * 100) : 0;
  const openTeDoen = teBezorgen.filter((a) => a.status === "Te doen").length;

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onTerug}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-ink-800"
      >
        <ArrowLeft className="h-4 w-4" />
        Terug naar straten
      </button>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-bold text-ink-900 sm:text-xl">{ronde.straat}</h2>
            <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>
          </div>
          <p className="text-sm text-ink-500">
            {[ronde.postcode, ronde.plaats, ronde.regio, monteur ? monteur.naam : null].filter(Boolean).join(" · ")}
          </p>
        </div>
        {isLeiding && (
          <button type="button" onClick={() => setVerwijder(true)} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50">
            <Trash2 className="h-4 w-4" /> Verwijderen
          </button>
        )}
      </div>

      {/* Werk en administratie uit elkaar */}
      <div className="flex gap-1 rounded-xl border border-ink-200 bg-ink-50 p-1">
        {([
          { k: "werk", label: "Het werk", bij: `${gegooid}/${teBezorgen.length} gegooid` },
          { k: "afhandeling", label: "Afhandeling", bij: STATUS_LABEL[status] },
        ] as const).map((t) => (
          <button
            key={t.k}
            type="button"
            onClick={() => setDeel(t.k)}
            className={`flex-1 rounded-lg px-3 py-2 text-sm font-bold transition-colors ${
              deel === t.k ? "bg-white text-ink-900 shadow-sm ring-1 ring-ink-200" : "text-ink-500 hover:text-ink-800"}`}
          >
            {t.label}
            <span className={`ml-1.5 text-xs font-medium ${deel === t.k ? "text-ink-500" : "text-ink-400"}`}>· {t.bij}</span>
          </button>
        ))}
      </div>

      {deel === "afhandeling" && (
      <div className="space-y-5">
      {/* Levenscyclus + rol-acties (zelfde flow als TAUW) */}
      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
          {TAUW_STATUS_VOLGORDE.map((s, i) => {
            const gedaan = i < huidigIndex, isNu = i === huidigIndex;
            return (
              <Fragment key={s}>
                <span className={`flex items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-semibold sm:px-2.5 sm:text-xs ${isNu ? "bg-brand-600 text-white" : gedaan ? "bg-green-100 text-green-700" : "bg-ink-100 text-ink-400"}`}>
                  <span className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] ${isNu ? "bg-white/25 text-white" : gedaan ? "bg-green-500 text-white" : "bg-ink-300 text-white"}`}>{gedaan ? "✓" : i + 1}</span>
                  {STATUS_LABEL[s]}
                </span>
                {i < TAUW_STATUS_VOLGORDE.length - 1 && <ChevronRight className="h-3.5 w-3.5 text-ink-300" />}
              </Fragment>
            );
          })}
        </div>

        <div className="border-t border-ink-100 pt-3">
          {status === "nieuw" && (isLeiding ? (
            <div className="flex flex-wrap items-center gap-2">
              <UserPlus className="h-4 w-4 text-ink-400" />
              <span className="text-sm text-ink-600">Wijs toe aan een werknemer:</span>
              <WerknemerKiezer values={toegewezenIds(ronde)} onChange={toewijzen} users={users} leegLabel="Kies werknemer…" />
            </div>
          ) : <p className="text-sm text-ink-500">Nog niet vrijgegeven door de beheerder.</p>)}

          {status === "toegewezen" && (
            <div className="flex flex-wrap items-center gap-2">
              {magWerken ? (
                <button type="button" onClick={() => setBevestigGereed(true)} className={knopPrimair}><Check className="h-4 w-4" /> Brieven gegooid → naar controle</button>
              ) : <p className="text-sm text-ink-500">Wordt gelopen door {monteur?.naam ?? "de werknemer"}.</p>}
              {isLeiding && <WerknemerKiezer values={toegewezenIds(ronde)} onChange={toewijzen} users={users} leegLabel="Niet toegewezen" />}
            </div>
          )}

          {status === "ter_controle" && (isLeiding ? (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={goedkeuren} className={knopPrimair}><Check className="h-4 w-4" /> Bevestigen</button>
              <button type="button" onClick={terugNaarWerknemer} className={knopKlein}><RotateCcw className="h-3.5 w-3.5" /> Terug naar werknemer</button>
            </div>
          ) : ikBenToegewezen ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-ink-500">Klaar gemeld — wacht op controle.</span>
              <button type="button" onClick={terugNaarWerknemer} className={knopKlein}><RotateCcw className="h-3.5 w-3.5" /> Terug naar mezelf — nog iets aanpassen</button>
            </div>
          ) : <p className="text-sm text-ink-500">Klaar gemeld — wacht op controle door de beheerder.</p>)}

          {status === "gecontroleerd" && (isLeiding ? (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={afronden} className={knopPrimair}><Check className="h-4 w-4" /> Afronden</button>
              <button type="button" onClick={terugNaarWerknemer} className={knopKlein}><RotateCcw className="h-3.5 w-3.5" /> Terug naar werknemer</button>
            </div>
          ) : <p className="text-sm text-ink-500">Goedgekeurd{controleur ? ` door ${controleur.naam}` : ""} — wacht op afronden door de beheerder.</p>)}

          {status === "verstuurd" && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-green-700"><Check className="h-4 w-4" /> Afgerond{ronde.verstuurdOp ? ` op ${datumKort(ronde.verstuurdOp)}` : ""}.</span>
              {isLeiding && <button type="button" onClick={terugNaarWerknemer} className={knopKlein}><RotateCcw className="h-3.5 w-3.5" /> Heropenen</button>}
            </div>
          )}
        </div>

        {/* Deadline — door de beheerder ingesteld, door iedereen zichtbaar */}
        <div className="flex flex-wrap items-center gap-2 border-t border-ink-100 pt-3">
          <CalendarClock className="h-4 w-4 text-ink-400" />
          <span className="text-sm text-ink-600">Deadline</span>
          {isLeiding ? (
            <>
              <div className="w-full sm:w-48"><DatumKiezer value={ronde.deadline ?? ""} onChange={(iso) => updateRonde(ronde.id, { deadline: iso || undefined })} placeholder="Geen deadline" /></div>
              {ronde.deadline && <button type="button" onClick={() => updateRonde(ronde.id, { deadline: undefined })} className="text-xs font-medium text-ink-400 hover:text-ink-600">wissen</button>}
            </>
          ) : (
            <span className={`text-sm font-semibold ${teLaat ? "text-red-600" : "text-ink-800"}`}>{ronde.deadline ? `${datumKort(ronde.deadline)}${teLaat ? " · te laat" : ""}` : "nog niet gezet"}</span>
          )}
        </div>
      </Card>

      {/* Regio — bepaalt de groepering in de database */}
      <Card className="flex flex-wrap items-center gap-x-3 gap-y-2 p-4">
        <span className="text-sm font-medium text-ink-600">Regio</span>
        <input value={ronde.regio ?? ""} disabled={!bewerkbaar} onChange={(e) => updateRonde(ronde.id, { regio: e.target.value })} placeholder="Onbekend" className="w-full rounded-lg border border-ink-200 px-2.5 py-1.5 text-sm outline-none focus:border-brand-400 disabled:bg-ink-50 disabled:text-ink-500 sm:w-40" />
        {bewerkbaar && <button type="button" onClick={() => updateRonde(ronde.id, { regio: afleidRegio(ronde.postcode, ronde.plaats) })} className={knopKlein}><Wand2 className="h-3.5 w-3.5" /> Auto uit postcode</button>}
      </Card>

      {/* Afronding: bevestigingsmail + concept-factuur (beschikbaar zodra het werk is goedgekeurd) */}
      {isLeiding && (status === "gecontroleerd" || status === "verstuurd") && (
        <Card className="space-y-3 p-4">
          <h3 className="text-sm font-bold text-ink-900">Afronding</h3>
          <div className="flex flex-wrap items-center gap-2">
            <a href={bevestigingsMail(ronde)} onClick={() => updateRonde(ronde.id, { mailVerstuurdOp: nu() })} className={knopKlein}>
              <Mail className="h-3.5 w-3.5" /> Bevestiging per mail
            </a>
            {ronde.mailVerstuurdOp && <span className="text-xs text-green-600">verstuurd op {datumKort(ronde.mailVerstuurdOp)}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {ronde.factuurId ? (
              <button type="button" onClick={() => navigeer("facturen", { factuur: ronde.factuurId })} className={knopKlein}><Receipt className="h-3.5 w-3.5" /> Open factuur</button>
            ) : (
              <button type="button" onClick={maakFactuur} className={knopPrimair}><Receipt className="h-4 w-4" /> Concept-factuur maken ({gegooid} brieven)</button>
            )}
          </div>
        </Card>
      )}

      </div>
      )}

      {deel === "werk" && (
      <div className="space-y-5">
      {/* Voortgang + chips */}
      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between text-sm">
          <span className="font-medium text-ink-700">Brieven gegooid</span>
          <span className="text-ink-500">
            {gegooid} / {teBezorgen.length} ({pct}%)
          </span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-ink-100">
          <div className="h-full rounded-full bg-green-500" style={{ width: `${pct}%` }} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 text-center sm:grid-cols-3">
          <div className="rounded-lg bg-ink-50 p-3">
            <div className="text-lg font-bold text-ink-900">{teBezorgen.length}</div>
            <div className="text-xs text-ink-500">Adressen</div>
          </div>
          <div className="rounded-lg bg-brand-50 p-3">
            <div className="text-lg font-bold text-brand-700">{bedrijven.length}</div>
            <div className="text-xs text-brand-600">Bedrijfspanden</div>
          </div>
          <div className="rounded-lg bg-amber-50 p-3">
            <div className="text-lg font-bold text-amber-700">{gaten.length + ontbrekend.length}</div>
            <div className="text-xs text-amber-600">Ontbrekend</div>
          </div>
        </div>
      </Card>

      {/* Looproute openen in Google Maps — automatisch in delen van max. 10 stops */}
      {routeDelen.length > 0 && (
        <Card className="p-4">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><MapPin className="h-5 w-5" /></span>
            <div className="min-w-0">
              <h4 className="text-sm font-bold text-ink-900">Looproute in Google Maps</h4>
              <p className="text-xs text-ink-500">
                {routeDelen.length === 1
                  ? `${routeDelen[0].aantal} ${routeDelen[0].aantal === 1 ? "adres" : "adressen"} — open de wandelroute`
                  : `${mapsBron.length} adressen, opgedeeld in ${routeDelen.length} delen van max. 10 stops`}
              </p>
            </div>
          </div>

          {routeDelen.length === 1 ? (
            <a
              href={routeDelen[0].url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-sm font-semibold text-white hover:bg-brand-700"
            >
              <Navigation className="h-4 w-4" /> Open looproute in Google Maps
              <ExternalLink className="h-4 w-4 opacity-80" />
            </a>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {routeDelen.map((deel, i) => (
                <a
                  key={i}
                  href={deel.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center gap-3 rounded-xl border border-ink-200 bg-ink-50/40 px-3 py-2.5 transition-colors hover:border-brand-300 hover:bg-brand-50"
                >
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-ink-900">Deel {i + 1}</div>
                    <div className="text-xs text-ink-500">Adres {deel.van}–{deel.tot} · {deel.aantal} stops</div>
                  </div>
                  <ExternalLink className="h-4 w-4 shrink-0 text-ink-300 transition-colors group-hover:text-brand-600" />
                </a>
              ))}
            </div>
          )}

          <p className="mt-3 flex items-start gap-1.5 text-xs text-ink-400">
            <Navigation className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              {nogTeDoen.length ? "De adressen die nog gedaan moeten worden, in looproute-volgorde." : "Alles is al gegooid — dit is de volledige looproute."}
              {routeDelen.length > 1 && " Google Maps doet max. 10 stops per route, dus loop de delen één voor één."}
            </span>
          </p>
        </Card>
      )}

      {/* Bedrijfspanden */}
      {bedrijven.length > 0 && (
        <Card className="p-5">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-ink-900">
            <Building2 className="h-4 w-4 text-brand-600" />
            Bedrijfspanden — persoonlijk afgeven
          </h3>
          <div className="flex flex-wrap gap-2">
            {bedrijven.map((a) => (
              <span
                key={a.id}
                className="rounded-lg bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-700 ring-1 ring-inset ring-brand-200"
              >
                {ronde.straat} {adresLabel(a)}
              </span>
            ))}
          </div>
        </Card>
      )}

      {/* Ontbrekende huisnummers */}
      {(gaten.length > 0 || ontbrekend.length > 0) && (
        <Card className="p-5" id="brieven-ontbrekend">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-ink-900">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            Ontbrekende huisnummers
          </h3>
          {gaten.length > 0 && (
            <div className="mb-3">
              <p className="mb-1.5 text-xs text-ink-500">
                Mogelijk overgeslagen in de nummering — klik om te melden:
              </p>
              <div className="flex flex-wrap gap-2">
                {gaten.map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={!bewerkbaar}
                    onClick={() => markeerOntbrekend(n)}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-sm font-medium text-amber-700 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {ronde.straat} {n}
                  </button>
                ))}
              </div>
            </div>
          )}
          {ontbrekend.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {ontbrekend.map((a) => (
                <span
                  key={a.id}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-100 px-2.5 py-1 text-sm font-medium text-amber-800"
                >
                  {ronde.straat} {adresLabel(a)} — gemeld
                  <button
                    type="button"
                    disabled={!bewerkbaar}
                    onClick={() => updateAdres(a.id, { ontbreekt: false })}
                    className="text-amber-600 hover:text-amber-900 disabled:opacity-40"
                    title="Terugzetten"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Looproute */}
      <div id="brieven-route">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-ink-900">
            <Route className="h-4 w-4 text-brand-600" />
            Beste looproute ({route.length} stops)
          </h3>
          <button
            type="button"
            disabled={!bewerkbaar}
            onClick={() => setToevoegenOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
            Adressen
          </button>
        </div>

        {/* Parkeer- & looptips bij de route */}
        {(bewerkbaar || ronde.parkeerNotitie) && (
          <textarea
            value={ronde.parkeerNotitie ?? ""}
            disabled={!bewerkbaar}
            onChange={(e) => updateRonde(ronde.id, { parkeerNotitie: e.target.value })}
            rows={2}
            placeholder="Parkeer- & looptips (bijv. parkeer bij nr. 2; oneven kant omhoog, even kant terug)"
            className="mb-3 w-full resize-none rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100 disabled:bg-ink-50 disabled:text-ink-500"
          />
        )}

        {toevoegenOpen && (
          <Card className="mb-3 space-y-4 p-4">
            <div>
              <p className="mb-1.5 text-xs font-medium text-ink-600">Reeks toevoegen</p>
              <div className="flex flex-wrap items-end gap-2">
                <input value={van} onChange={(e) => setVan(e.target.value)} inputMode="numeric" placeholder="van" className="w-20 rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-brand-400" />
                <input value={tot} onChange={(e) => setTot(e.target.value)} inputMode="numeric" placeholder="tot" className="w-20 rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-brand-400" />
                <div className="w-28"><Keuze value={kant} onChange={(w) => setKant(w as typeof kant)} opties={[{ waarde: "alle", label: "Alle" }, { waarde: "oneven", label: "Oneven" }, { waarde: "even", label: "Even" }]} size="sm" title="Kant" /></div>
                <button type="button" onClick={voegReeksToe} className="rounded-lg bg-ink-800 px-4 py-2 text-sm font-medium text-white hover:bg-ink-900">
                  Toevoegen
                </button>
              </div>
            </div>
            <div className="border-t border-ink-100 pt-3">
              <p className="mb-1.5 text-xs font-medium text-ink-600">Los adres toevoegen</p>
              <div className="flex flex-wrap items-end gap-2">
                <input value={losNr} onChange={(e) => setLosNr(e.target.value)} inputMode="numeric" placeholder="huisnr" className="w-24 rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-brand-400" />
                <input value={losToev} onChange={(e) => setLosToev(e.target.value)} placeholder="toev. (A)" className="w-24 rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-brand-400" />
                <button type="button" onClick={voegLosToe} className="rounded-lg bg-ink-800 px-4 py-2 text-sm font-medium text-white hover:bg-ink-900">
                  Toevoegen
                </button>
              </div>
            </div>
          </Card>
        )}

        {/* Selecteren + in één keer een status zetten */}
        {bewerkbaar && route.length > 0 && (
          <div className={`mb-2 flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
            selectie.size > 0 ? "border-brand-200 bg-brand-50" : "border-ink-200 bg-white"}`}>
            <button type="button" onClick={toggleAlles}
              className={`inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm font-semibold transition-colors ${
                allesGeselecteerd ? "bg-brand-600 text-white" : "text-ink-700 hover:bg-ink-100"}`}>
              {allesGeselecteerd ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4 text-ink-400" />}
              {allesGeselecteerd ? "Alles deselecteren" : "Alles selecteren"}
            </button>
            {selectie.size > 0 ? (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-bold text-brand-800 ring-1 ring-brand-200">
                  {selectie.size} geselecteerd
                </span>
                {/* Dezelfde kleuren als de bolletjes en de keuzelijst: groen is gedaan, oranje blanco,
                    rood niemand thuis. Eén betekenis per kleur door de hele pagina heen. */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button type="button" onClick={() => bulkStatus("Gegooid")} className="inline-flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-green-700"><span className="h-2 w-2 rounded-full bg-white" /> Gegooid</button>
                  <button type="button" onClick={() => bulkStatus("Blanco")} className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-600"><span className="h-2 w-2 rounded-full bg-white" /> Blanco</button>
                  <button type="button" onClick={() => bulkStatus("Niet thuis")} className="inline-flex items-center gap-1.5 rounded-lg bg-red-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-600"><span className="h-2 w-2 rounded-full bg-white" /> Niet thuis</button>
                  <button type="button" onClick={() => bulkStatus("Te doen")} className="rounded-lg border border-ink-200 bg-white px-3 py-1.5 text-xs font-semibold text-ink-600 hover:bg-ink-50">Terug naar te doen</button>
                </div>
                <button type="button" onClick={() => setSelectie(new Set())} className="ml-auto rounded-lg px-2 py-1.5 text-xs font-medium text-ink-400 hover:text-ink-700">Wis selectie</button>
              </>
            ) : (
              <span className="text-xs text-ink-500">Vink adressen aan om ze in één keer op gegooid, blanco of niet thuis te zetten.</span>
            )}
          </div>
        )}

        {route.length === 0 ? (
          <Card className="p-8 text-center text-sm text-ink-500">
            Nog geen adressen. Voeg een reeks toe (bijv. 1 t/m 30) om de looproute te maken.
          </Card>
        ) : (
          <div className="space-y-2" id="brieven-adressen">
            {route.map((a, i) => (
              <AdresRij
                key={a.id}
                adres={a}
                stap={i + 1}
                vergrendeld={!bewerkbaar}
                geselecteerd={selectie.has(a.id)}
                onToggleSelectie={bewerkbaar ? () => toggleSel(a.id) : undefined}
                navigeerUrl={googleMapsAdresUrl(ronde.straat, ronde.postcode, ronde.plaats, a)}
                onUpdate={(patch) => updateAdres(a.id, patch)}
                onVerwijder={() => verwijderAdres(a.id)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Klaarmelden hoort bij de administratie, maar je bent er hier mee klaar — dus staat de knop
          ook onderaan de lijst. Anders zou een werknemer hem op het andere tabblad moeten zoeken. */}
      {status === "toegewezen" && magWerken && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-brand-200 bg-brand-50 p-4">
          <div className="min-w-0">
            <div className="text-sm font-bold text-ink-900">Klaar met deze ronde?</div>
            <p className="text-xs text-ink-600">
              {openTeDoen > 0
                ? `Er ${openTeDoen === 1 ? "staat" : "staan"} nog ${openTeDoen} adres${openTeDoen === 1 ? "" : "sen"} op ‘Te doen’ — ${openTeDoen === 1 ? "die wordt" : "die worden"} bij het klaarmelden vanzelf afgeboekt.`
                : "Alle adressen zijn afgehandeld. Meld het klaar, dan gaat het naar de controle."}
            </p>
          </div>
          <button type="button" onClick={() => setBevestigGereed(true)} className={knopPrimair}>
            <Check className="h-4 w-4" /> Brieven gegooid → naar controle
          </button>
        </Card>
      )}
      </div>
      )}

      <Bevestig
        open={bevestigGereed}
        titel="Brieven klaar melden?"
        tekst={openTeDoen > 0
          ? `Let op: de ${openTeDoen} adres${openTeDoen === 1 ? "" : "sen"} die nog op ‘Te doen’ ${openTeDoen === 1 ? "staat" : "staan"} ${openTeDoen === 1 ? "wordt" : "worden"} meteen afgeboekt als gegooid, zodat er niets blijft openstaan. Wat je zelf op blanco of niet thuis hebt gezet blijft staan. Daarna gaat de ronde naar de beheerder ter controle.`
          : `Alle ${teBezorgen.length} adressen zijn afgehandeld. De ronde gaat naar de beheerder ter controle.`}
        bevestigLabel="Ja, klaar melden"
        bevestigTone="brand"
        onBevestig={() => { setBevestigGereed(false); naarControle(); }}
        onAnnuleer={() => setBevestigGereed(false)}
      />
      <Bevestig
        open={verwijder}
        titel="Ronde verwijderen"
        tekst={`Weet je het zeker dat je de ronde "${ronde.straat}" wilt verwijderen? Alle ${adressen.length} adressen gaan verloren.`}
        onBevestig={() => { deleteRonde(ronde.id); setVerwijder(false); onTerug(); }}
        onAnnuleer={() => setVerwijder(false)}
      />
    </div>
  );
}

// ── Nieuwe opdracht aanmaken ──
// Bij de start van een opdracht zijn straat, postcode en huisnummers nog niet bekend: die komen later
// binnen (adreslijst importeren of "Adres toevoegen" in de map). Daarom maak je hier alleen de map aan:
// PD-nummer, plaats/wijk (= de naam van de map) en eventueel de medewerker. In de map staat dan één lege
// "houder"-ronde die vanzelf verdwijnt zodra het eerste adres wordt toegevoegd (zie isLegeHouder).
function NieuweRonde({ onKlaar }: { onKlaar: (mapNaam?: string) => void }) {
  const { addRonde, users, currentUser, rondes, facturen } = useApp();
  const [plaats, setPlaats] = useState("");
  // Opdrachtgever (29-12-2026): verplicht — wie de opdracht aanvroeg en straks de factuur goedkeurt.
  const bekendeOg = bekendeOpdrachtgevers(facturen, rondes);
  const [ogNaam, setOgNaam] = useState("");
  const [ogEmail, setOgEmail] = useState("");
  const ogGeldig = ogNaam.trim().length > 1 && /\S+@\S+\.\S+/.test(ogEmail.trim());
  const kiesOgNaam = (v: string) => { setOgNaam(v); const b = bekendeOg.find((x) => x.naam.toLowerCase() === v.trim().toLowerCase()); if (b) setOgEmail(b.email); };
  const [pdCijfers, setPdCijfers] = useState("");
  const [pdSoort, setPdSoort] = useState<"pd" | "order">("pd");
  const [toegewezen, setToegewezen] = useState<string[]>(
    currentUser?.rol === "monteur" ? [currentUser.id] : []
  );
  const toegewezenAan = toegewezen[0] ?? "";

  const maak = () => {
    const basis = plaats.trim();
    if (!basis || !ogGeldig) return;
    // Mapnamen moeten uniek zijn, anders valt de nieuwe opdracht samen met een bestaande map.
    const bezet = new Set(rondes.filter((r) => !r.verwijderd).map((r) => r.mapNaam || r.straat));
    let mapNaam = basis;
    for (let i = 2; bezet.has(mapNaam); i++) mapNaam = `${basis} (${i})`;
    addRonde({
      straat: "",
      postcode: "",
      plaats: basis,
      mapNaam,
      ...toewijzingPatch(toegewezen),
      aangemaakt: new Date().toISOString(),
      // Direct toegewezen → "Bij werknemer", anders "Aangemaakt".
      status: toegewezenAan ? "toegewezen" : "nieuw",
      toegewezenOp: toegewezenAan ? new Date().toISOString() : undefined,
      adressen: [],
      regio: afleidRegio("", basis),
      pdNummer: pdWaarde(pdCijfers, pdSoort),
      opdrachtgever: { naam: ogNaam.trim(), email: ogEmail.trim() },
    });
    onKlaar(mapNaam);
  };

  const inputCls =
    "w-full rounded-lg border border-ink-200 px-3 py-2.5 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100";

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <button type="button" onClick={() => onKlaar()} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-ink-800">
        <ArrowLeft className="h-4 w-4" />
        Terug
      </button>
      <h2 className="text-lg font-bold text-ink-900 sm:text-xl">Nieuwe brievenronde</h2>

      <Card className="space-y-4 p-5">
        <PdVeld cijfers={pdCijfers} onChange={setPdCijfers} soort={pdSoort} onSoort={setPdSoort} />
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-ink-700">Plaats / wijk</span>
          <input value={plaats} onChange={(e) => setPlaats(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") maak(); }} placeholder="Rotterdam-Noord" className={inputCls} />
          <span className="mt-1 block text-xs text-ink-400">Dit wordt de naam van de opdracht. Straten en huisnummers voeg je later toe in de map.</span>
        </label>
        <div className="rounded-xl border border-brand-100 bg-brand-50/40 p-3">
          <div className="mb-2 text-sm font-bold text-ink-900">Opdrachtgever <span className="font-normal text-red-600">*</span></div>
          <div className="space-y-3">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink-700">Naam</span>
              <input list="ronde-og" value={ogNaam} onChange={(e) => kiesOgNaam(e.target.value)} placeholder={bekendeOg.length ? "Kies of typ een naam" : "Naam opdrachtgever"} className={inputCls} autoComplete="off" />
              <datalist id="ronde-og">{bekendeOg.map((b) => <option key={b.email} value={b.naam}>{b.email}</option>)}</datalist>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink-700">E-mailadres</span>
              <input type="email" inputMode="email" value={ogEmail} onChange={(e) => setOgEmail(e.target.value)} placeholder="naam@stedin.net" className={inputCls} autoComplete="off" />
            </label>
            <span className="block text-xs text-ink-400">Wie de opdracht aanvroeg en de factuur goedkeurt. De factuur neemt dit automatisch over.</span>
          </div>
        </div>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-ink-700">Toewijzen aan medewerker</span>
          <WerknemerKiezer values={toegewezen} onChange={setToegewezen} users={users} leegLabel="— Nog niet toewijzen —" />
          <span className="mt-1 block text-xs text-ink-400">
            De medewerker ziet deze ronde direct op zijn eigen account.
          </span>
        </label>
      </Card>

      {plaats.trim() && !ogGeldig && <p className="text-sm font-semibold text-red-600">Vul de naam en een geldig e-mailadres van de opdrachtgever in.</p>}
      <button type="button" onClick={maak} disabled={!plaats.trim() || !ogGeldig} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-40 sm:w-auto">
        <Plus className="h-4 w-4" />
        Ronde aanmaken
      </button>
    </div>
  );
}

// Een nieuwe opdracht begint met een lege "houder" (geen straat, geen adressen) zodat de map bestaat.
const isLegeHouder = (r: Brievenronde) => !r.straat.trim() && r.adressen.length === 0;

// ── Hoofdcomponent ──
// ── Groeperen per werkweek (zelfde layout als de TAUW-pagina) ──
const NL_MAANDEN = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
function weekStartISO(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d.getTime())) return "";
  const dag = (d.getDay() + 6) % 7; // maandag = 0
  d.setDate(d.getDate() - dag);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function weekLabel(maandagISO: string): string {
  const [j, mnd, d] = maandagISO.split("-").map(Number);
  if (!j) return "Zonder datum";
  return `Week van ${d} ${NL_MAANDEN[mnd - 1]} ${j}`;
}
const teGooien = (r: Brievenronde) => r.adressen.filter((a) => !a.ontbreekt && a.status !== "Gegooid").length;
// Bij afronden/doorsturen: alles wat nog op "Te doen" staat gaat op "Gegooid". Blanco en niet-thuis
// blijven staan (dat is bewust vastgelegd werk) en ontbrekende huisnummers blijven ontbrekend.
const alsGedaan = (adr: Adres[]) => adr.map((a) => (!a.ontbreekt && a.status === "Te doen" ? { ...a, status: "Gegooid" as const } : a));
const isOpenRonde = (r: Brievenronde) => r.status !== "verstuurd";
// Peildatum voor sortering/groepering: deadline → aanmaakdatum.
const peildatum = (r: Brievenronde) => r.deadline || r.aangemaakt.slice(0, 10);
const sorteerAdr = (adr: Adres[]) => [...adr].sort((a, b) => a.huisnummer - b.huisnummer || a.toevoeging.localeCompare(b.toevoeging, "nl", { numeric: true }));

// Samenvatting van één map. Gedeeld door de maprij in het overzicht en de detailpagina, zodat de
// tellingen op allebei nooit uit elkaar lopen.
// Wanneer zijn de brieven van deze opdracht gegooid? Op basis van gegooidOp per adres (anders de afronddatum).
const DAG = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric" });
function gegooidOpLabel(rondes: Brievenronde[]): string {
  const dagen = rondes.flatMap((r) => r.adressen.map((a) => a.gegooidOp?.slice(0, 10)).filter((d): d is string => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d)));
  if (!dagen.length) for (const r of rondes) if (r.verstuurdOp) dagen.push(r.verstuurdOp.slice(0, 10));
  if (!dagen.length) return "";
  dagen.sort();
  const [van, tot] = [dagen[0], dagen[dagen.length - 1]];
  return van === tot ? `gegooid ${DAG(van)}` : `gegooid ${DAG(van)} – ${DAG(tot)}`;
}

function mapStats(alle: Brievenronde[]) {
  const echt = alle.filter((r) => !isLegeHouder(r));
  const rondes = echt.length ? echt : alle;
  const aantalStraten = echt.length;
  const teBezorgen = rondes.flatMap((r) => r.adressen.filter((a) => !a.ontbreekt));
  // "Afgegooid" én "Blanco" tellen als afgehandeld (allebei bezorgd; blanco = leeg papiertje gegeven).
  const afgehandeld = teBezorgen.filter((a) => a.status === "Gegooid" || a.status === "Blanco").length;
  const openA = teBezorgen.length - afgehandeld;
  const pd = rondes.find((r) => r.pdNummer)?.pdNummer ?? "";
  const alAfgerond = rondes.length > 0 && rondes.every((r) => r.status === "verstuurd");
  return {
    teBezorgen,
    openA,
    pd,
    alAfgerond,
    pct: teBezorgen.length ? Math.round((afgehandeld / teBezorgen.length) * 100) : 0,
    regel: `${aantalStraten ? `${aantalStraten} ${aantalStraten === 1 ? "straat" : "straten"}` : "nog geen adressen"} · ${teBezorgen.length} adressen · ${openA} open${pd ? ` · ${pd}` : ""}${gegooidOpLabel(rondes) ? ` · ${gegooidOpLabel(rondes)}` : ""}${alAfgerond ? " · ✓ boekhouding" : ""}`,
  };
}

// Eén map in het overzicht: klik erop en de hele map opent op een eigen pagina. Verwijderen kan hier
// direct, zodat je de map daarvoor niet eerst hoeft te openen.
function MapRij({ naam, rondes, isLeiding, onOpen }: { naam: string; rondes: Brievenronde[]; isLeiding: boolean; onOpen: () => void }) {
  const { updateRonde } = useApp();
  const [vraagVerwijder, setVraagVerwijder] = useState(false);
  const { teBezorgen, openA, pct, regel } = mapStats(rondes);
  const [vraagBoek, setVraagBoek] = useState(false);
  // Zacht verwijderen: de map uit het overzicht halen, maar de rondes blijven in de database staan.
  const verwijderMap = () => { const nu = new Date().toISOString(); rondes.forEach((r) => updateRonde(r.id, { verwijderd: true, verwijderdOp: nu })); setVraagVerwijder(false); };
  // Alles afgegooid en nog niet doorgestuurd? Dan is dit de laatste handeling voor deze map.
  const klaarOmDoorTeSturen = isLeiding && teBezorgen.length > 0 && openA === 0 && rondes.some((r) => !r.boekhouding);
  const naarBoekhouding = () => {
    const nu = new Date().toISOString();
    rondes.forEach((r) => updateRonde(r.id, { status: "verstuurd", verstuurdOp: nu, boekhouding: "te_factureren", doorgestuurdOp: nu }));
    setVraagBoek(false);
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-card transition-shadow hover:shadow-cardhover">
      <div className="flex items-center gap-2 px-4 py-3">
        <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-2 text-left" title="Map openen">
          <span className="shrink-0 rounded-lg bg-brand-50 p-2.5 text-brand-600"><Folder className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold text-ink-900">{naam}</span>
            <span className="block truncate text-xs text-ink-500">{regel}</span>
          </span>
        </button>
        {klaarOmDoorTeSturen && (
          <button type="button" onClick={() => setVraagBoek(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-green-600 px-3 py-2 text-xs font-bold text-white hover:bg-green-700">
            <Send className="h-3.5 w-3.5" /> Naar boekhouding
          </button>
        )}
        {isLeiding && <button type="button" onClick={() => setVraagVerwijder(true)} className="shrink-0 rounded-lg p-2 text-ink-400 hover:bg-red-50 hover:text-red-600" title="Map verwijderen"><Trash2 className="h-4 w-4" /></button>}
        <button type="button" onClick={onOpen} className="shrink-0 rounded-lg p-1 text-ink-300 hover:bg-ink-100 hover:text-ink-600" title="Map openen" aria-label="Map openen"><ChevronRight className="h-5 w-5" /></button>
      </div>
      <div className="h-1 bg-ink-100"><div className="h-full bg-green-500" style={{ width: `${pct}%` }} /></div>
      <Bevestig
        open={vraagBoek}
        titel="Hele map naar de boekhouding?"
        tekst={`"${naam}" (${rondes.length} ${rondes.length === 1 ? "straat" : "straten"} · ${teBezorgen.length} adressen) is helemaal afgegooid. Hij gaat door naar de boekhouding en komt te staan onder "Klaar voor Stedin", waar de administratie hem factureert.`}
        bevestigLabel="Naar boekhouding"
        bevestigTone="brand"
        onBevestig={naarBoekhouding}
        onAnnuleer={() => setVraagBoek(false)}
      />
      <Bevestig open={vraagVerwijder} titel="Map verwijderen" tekst={`Weet je het zeker dat je de map "${naam}" (${rondes.length} ${rondes.length === 1 ? "straat" : "straten"} · ${teBezorgen.length} adressen) wilt verwijderen? De map verdwijnt uit dit overzicht, maar blijft bewaard in de database — je kunt 'm onder het tabblad "Archief" weer terugzetten.`} bevestigLabel="Ja, verwijderen" onBevestig={verwijderMap} onAnnuleer={() => setVraagVerwijder(false)} />
    </div>
  );
}

// De map op een eigen pagina: map-brede acties (naam, PD-nummer, deadline, toewijzen, route,
// boekhouding) en de adressen per straat in looproute-volgorde.
function MapDetail({ naam, rondes, isLeiding, onOpenRonde, onTerug }: { naam: string; rondes: Brievenronde[]; isLeiding: boolean; onOpenRonde: (id: string) => void; onTerug: () => void }) {
  const { updateRonde, addRonde, users, currentUser } = useApp();
  // Begin bovenaan: anders blijf je hangen op de scrollpositie van het overzicht.
  useEffect(() => { scrollNaarBoven(); }, []);
  const [naamBewerk, setNaamBewerk] = useState<string | null>(null);
  const [pdBewerk, setPdBewerk] = useState(false);
  const [routeOpen, setRouteOpen] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [blancoOpen, setBlancoOpen] = useState(false);
  // Bevestigen opdracht (16-12-2026): straten die ter controle bij de leidinggevende liggen in één keer bevestigen.
  const terControle = rondes.filter((r) => r.status === "ter_controle");
  const bevestigOpdracht = () => { const nu = new Date().toISOString(); for (const r of terControle) updateRonde(r.id, { status: "gecontroleerd", gecontroleerdDoor: currentUser?.id, gecontroleerdOp: nu }); };
  const [vraagBoek, setVraagBoek] = useState(false);
  const [boekKlaar, setBoekKlaar] = useState(0); // >0 → succes-popup met aantal verzonden adressen
  const [sel, setSel] = useState<Set<string>>(new Set()); // geselecteerde adres-id's voor bulk-acties
  // 22-12-2026: geen tik-modus meer — één tik op een adres zet hem op gegooid (groen), nog een tik terug.
  const tikModus: BriefStatus | null = "Gegooid";
  const [voegToe, setVoegToe] = useState(false); // handmatig adres-formulier open
  const [nieuw, setNieuw] = useState({ straat: "", huisnummer: "", toevoeging: "", postcode: "", plaats: "" });
  const nu = () => new Date().toISOString();

  // Straten met nog te gooien adressen bovenaan (open werk eerst), daarna op naam/postcode. De volgorde
  // wordt vastgezet zolang je in de map bent: anders springt een straat die je net met "Hele straat" hebt
  // afgegooid meteen naar onderen en lijkt het alsof de huisnummers niet groen zijn geworden.
  const volgordeRef = useRef<string[]>([]);
  const bekend = new Set(volgordeRef.current);
  const nieuweIds = [...rondes].sort((a, b) => {
    const oa = teGooien(a) > 0 ? 0 : 1, ob = teGooien(b) > 0 ? 0 : 1;
    if (oa !== ob) return oa - ob;
    return a.straat.localeCompare(b.straat, "nl") || a.postcode.localeCompare(b.postcode);
  }).map((r) => r.id).filter((id) => !bekend.has(id));
  if (nieuweIds.length) volgordeRef.current = [...volgordeRef.current, ...nieuweIds];
  const plek = new Map(volgordeRef.current.map((id, i) => [id, i]));
  const straten = [...rondes].filter((r) => !isLegeHouder(r)).sort((a, b) => (plek.get(a.id) ?? 0) - (plek.get(b.id) ?? 0));
  const houder = rondes.find(isLegeHouder);
  const { teBezorgen, openA, pct, pd, regel } = mapStats(rondes);
  const deadline = rondes.find((r) => r.deadline)?.deadline ?? "";
  // Alle medewerkers van deze opdracht (ook als de straten over meerdere mensen zijn verdeeld).
  const toegewezen = [...new Set(rondes.flatMap((r) => toegewezenIds(r)))];

  // Route vanuit Rotterdam: zodra de route opengaat, zetten we de straten op volgorde (zie lib/brieven).
  const [routeVolgorde, setRouteVolgorde] = useState<string[] | null>(null);
  const stratenSleutel = straten.map((r) => r.id).join(",");
  useEffect(() => {
    if (!routeOpen) return;
    let weg = false;
    void stratenVanafRotterdam(straten).then((v) => { if (!weg) setRouteVolgorde(v.map((r) => r.id)); });
    return () => { weg = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeOpen, stratenSleutel]);
  const routeStraten = routeVolgorde ? [...straten].sort((a, b) => routeVolgorde.indexOf(a.id) - routeVolgorde.indexOf(b.id)) : straten;
  const routeStops = routeStraten.flatMap((r) => sorteerAdr(r.adressen.filter((a) => !a.ontbreekt)).map((a) => adresVolledig(r.straat, r.postcode, r.plaats, a)));
  const routeDelen = googleMapsRouteVanTeksten(routeStops);

  const hernoem = (v: string) => { const n = v.trim(); if (n) rondes.forEach((r) => updateRonde(r.id, { mapNaam: n })); setNaamBewerk(null); };
  const zetPd = (v: string) => rondes.forEach((r) => updateRonde(r.id, { pdNummer: v.trim() || undefined }));
  const zetDeadline = (d: string) => rondes.forEach((r) => updateRonde(r.id, { deadline: d || undefined }));
  const zetToegewezen = (ids: string[]) => rondes.forEach((r) => updateRonde(
    r.id,
    ids.length
      ? (r.status === "nieuw" ? { ...toewijzingPatch(ids), status: "toegewezen", toegewezenOp: nu() } : toewijzingPatch(ids))
      // "Niemand" gekozen: haal de toewijzing weg én zet een nog-niet-gestarte ronde terug naar "nieuw"
      // (anders blijft 'ie in "toegewezen" hangen zonder monteur en kan niemand 'm meer oppakken).
      : { toegewezenAan: undefined, extraToegewezen: undefined, status: r.status === "toegewezen" ? "nieuw" : r.status, toegewezenOp: undefined },
  ));
  // De hele map afronden: alles wat nog op "Te doen" staat wordt meteen afgegooid, zodat álle
  // huisnummers als gedaan geregistreerd staan voor de factuur. Selecteren is dus niet nodig.
  // Afronden volgens het werkproces Brieven (17-12-2026):
  //  1. Opdracht afronden — alles wat nog "Te doen" is wordt afgegooid en gaat ter controle naar de leidinggevende;
  //  2. Bevestigen opdracht — de leidinggevende bevestigt (banner hieronder);
  //  3. Bevestiging opdrachtgever — na het bevestigen aan de opdrachtgever gaat de opdracht naar het archief
  //     (en klaar om te factureren).
  const fase = rondes.length === 0 ? 0
    : rondes.every((r) => r.status === "verstuurd") ? 4
    : rondes.every((r) => r.status === "gecontroleerd" || r.status === "verstuurd") ? 3
    : rondes.every((r) => r.status === "ter_controle" || r.status === "gecontroleerd" || r.status === "verstuurd") ? 2 : 1;
  const opdrachtAfronden = () => { rondes.forEach((r) => { if (r.status !== "ter_controle" && r.status !== "gecontroleerd" && r.status !== "verstuurd") updateRonde(r.id, { adressen: alsGedaan(r.adressen), status: "ter_controle" }); }); setVraagBoek(false); };
  const bevestigOpdrachtgever = () => { const n = teBezorgen.length; const t = nu(); rondes.forEach((r) => updateRonde(r.id, { status: "verstuurd", verstuurdOp: r.verstuurdOp ?? t, boekhouding: "te_factureren", doorgestuurdOp: t })); setBoekKlaar(n); };

  // ── Adressen selecteren (per stuk / hele straat / alles) en in bulk markeren ──
  const alleIds = straten.flatMap((r) => r.adressen.filter((a) => !a.ontbreekt).map((a) => a.id));
  const allesGesel = alleIds.length > 0 && alleIds.every((id) => sel.has(id));
  const toggleSel = (id: string) => setSel((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const selecteerAlles = () => setSel(allesGesel ? new Set() : new Set(alleIds));
  const selecteerStraat = (r: Brievenronde) => {
    const ids = r.adressen.filter((a) => !a.ontbreekt).map((a) => a.id);
    const vol = ids.length > 0 && ids.every((id) => sel.has(id));
    setSel((p) => { const n = new Set(p); ids.forEach((id) => (vol ? n.delete(id) : n.add(id))); return n; });
  };
  const markeer = (status: BriefStatus) => {
    rondes.forEach((r) => { if (r.adressen.some((a) => sel.has(a.id))) updateRonde(r.id, { adressen: r.adressen.map((a) => (sel.has(a.id) ? { ...a, status } : a)) }); });
    setSel(new Set());
  };

  // Tik-modus: één tik zet direct de gekozen status (nog een keer tikken = terug naar Te doen). Zo vink je
  // tijdens het lopen snel af wat je hebt gedaan — zonder eerst te selecteren — en gooi je nooit dubbel.
  const tikModusLabel = tikModus === "Gegooid" ? "afgegooid" : tikModus === "Blanco" ? "blanco" : "";
  const tikModusDot = tikModus === "Gegooid" ? "bg-green-500" : "bg-sky-500";
  const zetAdresStatus = (adresId: string, status: BriefStatus) => {
    rondes.forEach((r) => { if (r.adressen.some((a) => a.id === adresId)) updateRonde(r.id, { adressen: r.adressen.map((a) => (a.id === adresId ? { ...a, status } : a)) }); });
  };
  const tikAdres = (a: { id: string; status: BriefStatus }) => { if (!tikModus) { toggleSel(a.id); return; } zetAdresStatus(a.id, a.status === tikModus ? "Te doen" : tikModus); };
  const tikStraat = (r: Brievenronde) => {
    if (!tikModus) { selecteerStraat(r); return; }
    const status = tikModus;
    const echte = r.adressen.filter((a) => !a.ontbreekt);
    const alleAl = echte.length > 0 && echte.every((a) => a.status === status);
    updateRonde(r.id, { adressen: r.adressen.map((a) => (a.ontbreekt ? a : { ...a, status: alleAl ? "Te doen" : status })) });
  };

  // Handmatig een adres toevoegen aan de map (aan de bestaande straat of een nieuwe straat in deze map).
  const openToevoegen = () => { setNieuw((n) => ({ ...n, postcode: n.postcode || rondes[0]?.postcode || "", plaats: n.plaats || rondes[0]?.plaats || "" })); setVoegToe((v) => !v); };
  const adresToevoegen = () => {
    const straat = nieuw.straat.trim();
    const nr = parseInt(nieuw.huisnummer.replace(/\D/g, ""), 10);
    if (!straat || !nr) return;
    const postcode = (nieuw.postcode.trim() || rondes[0]?.postcode || "").trim();
    const plaats = (nieuw.plaats.trim() || rondes[0]?.plaats || "").trim();
    const adres = nieuwAdres(nr, nieuw.toevoeging.trim());
    const bestaande = rondes.find((r) => r.straat.toLowerCase() === straat.toLowerCase() && r.postcode.toLowerCase() === postcode.toLowerCase());
    if (bestaande) updateRonde(bestaande.id, { adressen: [...bestaande.adressen, adres] });
    else if (houder) updateRonde(houder.id, { straat, postcode, plaats, adressen: [adres] });
    else addRonde({ straat, postcode, plaats, mapNaam: naam, pdNummer: pd || undefined, aangemaakt: nu(), status: "nieuw", adressen: [adres] });
    setNieuw({ straat: "", huisnummer: "", toevoeging: "", postcode, plaats }); // klaar voor het volgende adres
  };

  return (
    <div className="space-y-4">
      <BestandScanModal open={pdfOpen} projectId="" projectNaam="Brieven" doelMap={naam} doelPd={pd || undefined} onSluit={() => setPdfOpen(false)} />
      <button type="button" onClick={onTerug} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-ink-800"><ArrowLeft className="h-4 w-4" /> Terug naar overzicht</button>

      <div className="overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-card">
        <div className="flex items-center gap-2 px-4 py-3">
          <span className="shrink-0 rounded-lg bg-brand-50 p-2.5 text-brand-600"><Folder className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            {naamBewerk !== null ? (
              <input autoFocus aria-label="Mapnaam" value={naamBewerk} onChange={(e) => setNaamBewerk(e.target.value)} onBlur={() => hernoem(naamBewerk)} onKeyDown={(e) => { if (e.key === "Enter") hernoem(naamBewerk); if (e.key === "Escape") setNaamBewerk(null); }} className="w-full rounded border border-ink-300 px-2 py-1 text-base font-bold outline-none focus:border-brand-400" />
            ) : (
              <div className="truncate text-base font-bold text-ink-900">{naam}</div>
            )}
            <div className="truncate text-xs text-ink-500">{regel}</div>
          </div>
          {isLeiding && naamBewerk === null && <button type="button" onClick={() => setNaamBewerk(naam)} className="shrink-0 rounded-lg p-2 text-ink-400 hover:bg-ink-100 hover:text-brand-600" title="Naam wijzigen" aria-label="Naam wijzigen"><Pencil className="h-4 w-4" /></button>}
        </div>
        <div className="h-1 bg-ink-100"><div className="h-full bg-green-500" style={{ width: `${pct}%` }} /></div>

        <div className="space-y-4 border-t border-ink-100 p-4">
          {isLeiding && (
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <span className="mb-1 block text-xs font-semibold text-ink-600">{pd ? pdLabel(pd) : "PD-nummer of ordernummer"}</span>
                {pd && !pdBewerk ? (
                  // Eenmaal ingevuld staat het PD-nummer op slot — bewust wijzigen via het potlood.
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex w-40 items-center rounded-lg border border-ink-200 bg-ink-50 px-3 py-2 text-sm font-semibold text-ink-800">{pd}</span>
                    <button type="button" onClick={() => setPdBewerk(true)} className="rounded-lg p-2 text-ink-400 hover:bg-ink-100 hover:text-brand-600" title="PD-nummer wijzigen" aria-label="PD-nummer wijzigen"><Pencil className="h-4 w-4" /></button>
                  </div>
                ) : (
                  <input
                    autoFocus={pdBewerk}
                    defaultValue={pd}
                    onBlur={(e) => { zetPd(e.target.value); setPdBewerk(false); }}
                    onKeyDown={(e) => { if (e.key === "Enter") { zetPd((e.target as HTMLInputElement).value); setPdBewerk(false); } if (e.key === "Escape") setPdBewerk(false); }}
                    placeholder="PD137103 of 12345678"
                    className="w-44 rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-brand-400"
                  />
                )}
              </div>
              <div>
                <span className="mb-1 block text-xs font-semibold text-ink-600">Deadline</span>
                <div className="w-44"><DatumKiezer value={deadline} onChange={zetDeadline} placeholder="Geen deadline" /></div>
              </div>
              <div>
                <span className="mb-1 block text-xs font-semibold text-ink-600">Toewijzen (één of meer medewerkers)</span>
                <WerknemerKiezer values={toegewezen} onChange={zetToegewezen} users={users} leegLabel="Niemand" />
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setRouteOpen((o) => !o)} className="inline-flex items-center gap-2 rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm font-semibold text-ink-700 hover:bg-ink-50"><Route className="h-4 w-4" /> Google Maps route{routeDelen.length > 1 ? ` (${routeDelen.length} delen)` : ""}</button>
            <button type="button" onClick={() => setBlancoOpen((o) => !o)} className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold ${blancoOpen ? "border-amber-400 bg-amber-50 text-amber-700" : "border-ink-200 bg-white text-ink-700 hover:bg-ink-50"}`}><Calculator className="h-4 w-4" /> Blanco's gegooid{blancoTotaal(rondes) ? ` (${blancoTotaal(rondes)})` : ""}</button>
            {fase === 1 && <button type="button" onClick={() => setVraagBoek(true)} className="inline-flex items-center gap-2 rounded-lg bg-green-600 px-3 py-2 text-sm font-semibold text-white hover:bg-green-700"><CheckCircle2 className="h-4 w-4" /> Opdracht afronden</button>}
            {fase === 3 && isLeiding && <button type="button" onClick={bevestigOpdrachtgever} className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700"><Send className="h-4 w-4" /> Bevestigd aan opdrachtgever</button>}
          </div>
          {/* Stappen zoals in Werkprocessen → Brieven */}
          {fase > 0 && (
            <div className="grid grid-cols-3 gap-1.5 text-[11px] font-semibold sm:text-xs">
              {["Opdracht afronden", "Bevestigen opdracht", "Bevestiging opdrachtgever"].map((t, i) => {
                const klaar = fase > i + 1; const nu_ = fase === i + 1;
                return (
                  <div key={t} className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 ${klaar ? "bg-green-50 text-green-700" : nu_ ? "bg-brand-50 text-brand-700 ring-1 ring-brand-200" : "bg-ink-50 text-ink-400"}`}>
                    <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${klaar ? "bg-green-500 text-white" : nu_ ? "bg-brand-600 text-white" : "bg-ink-200 text-ink-500"}`}>{klaar ? <Check className="h-3 w-3" /> : i + 1}</span>
                    <span className="truncate">{t}</span>
                  </div>
                );
              })}
            </div>
          )}
          {isLeiding && terControle.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-green-200 bg-green-50 px-4 py-3">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-green-600" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-ink-900">Brieven gegooid — klaar om te bevestigen</div>
                <div className="text-xs text-ink-500">{terControle.length} {terControle.length === 1 ? "straat ligt" : "straten liggen"} bij jou ter controle.</div>
              </div>
              <button type="button" onClick={bevestigOpdracht} className="inline-flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-sm font-bold text-white hover:bg-green-700"><Check className="h-4 w-4" /> Bevestigen opdracht</button>
            </div>
          )}
          {blancoOpen && <BlancoBerekening rondes={rondes} />}
          {routeOpen && (
            <div className="flex flex-wrap gap-2">
              <span className="w-full text-xs text-ink-500">Start bij jouw locatie, eerste straat het dichtst bij Rotterdam{routeVolgorde ? "" : " (volgorde wordt bepaald…)"}.</span>
              {routeDelen.length === 0 ? <span className="text-xs text-ink-400">Geen adressen.</span> : routeDelen.map((d, i) => (
                <a key={i} href={d.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 bg-ink-50 px-3 py-1.5 text-xs font-medium text-ink-700 hover:bg-ink-100"><Navigation className="h-3.5 w-3.5" /> {routeDelen.length > 1 ? `Deel ${i + 1}: ` : "Route: "}adres {d.van}–{d.tot} <ExternalLink className="h-3 w-3" /></a>
              ))}
            </div>
          )}

          {/* Tik een adres aan = gegooid (groen); nog een keer tikken zet hem terug. Met "Alles selecteren"
              zet je in één keer alles op gegooid of terug. */}
          <div className="space-y-2">
              <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-3 py-2.5 transition-colors ${
                sel.size > 0 ? "border-brand-200 bg-brand-50" : "border-ink-200 bg-white"}`}>
                <button type="button" onClick={selecteerAlles}
                  className={`inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm font-semibold transition-colors ${
                    allesGesel ? "bg-brand-600 text-white" : "text-ink-700 hover:bg-ink-100"}`}>
                  {allesGesel ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4 text-ink-400" />}
                  {allesGesel ? "Alles deselecteren" : "Alles selecteren"}
                </button>
                {sel.size > 0 ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-bold text-brand-800 ring-1 ring-brand-200">
                      {sel.size} geselecteerd
                    </span>
                    <div className="ml-auto flex flex-wrap items-center gap-2">
                      <button type="button" onClick={() => markeer("Gegooid")} className="inline-flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-green-700"><Check className="h-3.5 w-3.5" /> Afgegooid ({sel.size})</button>
                      <button type="button" onClick={() => markeer("Te doen")} className="rounded-lg border border-ink-200 bg-white px-3 py-1.5 text-xs font-semibold text-ink-600 hover:bg-ink-50">Terug naar te doen</button>
                      <button type="button" onClick={() => setSel(new Set())} className="rounded-lg px-2 py-1.5 text-xs font-medium text-ink-400 hover:text-ink-700">Wis</button>
                    </div>
                  </>
                ) : (
                  <span className="ml-auto text-xs text-ink-400">Tik een adres aan: dan is hij gegooid (groen). Nog een keer tikken zet hem terug.</span>
                )}
              </div>
          </div>

          <div className="space-y-3">
            {straten.length === 0 && (
              <div className="rounded-xl border border-dashed border-ink-200 bg-ink-50/60 px-4 py-5 text-center text-sm text-ink-500">
                <p>Nog geen adressen in deze opdracht. Lees de brieven-PDF in, of voeg adressen los toe met <b className="text-ink-700">Adres toevoegen</b> hieronder.</p>
                <button type="button" onClick={() => setPdfOpen(true)}
                  className="mt-3 inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">
                  <FileUp className="h-4 w-4" /> Brieven-PDF invoegen
                </button>
              </div>
            )}
            {straten.map((r) => {
              const straatIds = r.adressen.filter((a) => !a.ontbreekt).map((a) => a.id);
              const straatVol = straatIds.length > 0 && straatIds.every((id) => sel.has(id));
              return (
                <div key={r.id}>
                  <div className="mb-1.5 flex items-center gap-2">
                    <button type="button" onClick={() => tikStraat(r)} className="inline-flex min-w-0 items-center gap-1.5 text-left text-sm font-semibold text-ink-800 hover:text-brand-700" title={tikModus ? `Hele straat op ${tikModusLabel}` : "Hele straat selecteren"}>
                      {tikModus
                        ? <span className={`h-4 w-4 shrink-0 rounded ${tikModusDot}`} />
                        : straatVol ? <CheckSquare className="h-4 w-4 shrink-0 text-brand-600" /> : <Square className="h-4 w-4 shrink-0 text-ink-300" />}
                      <span className="truncate">{r.straat} <span className="font-normal text-ink-400">· {r.plaats} · {straatIds.length}</span></span>
                    </button>
                    {(() => {
                      const echte = r.adressen.filter((a) => !a.ontbreekt);
                      const aan = tikModus ? echte.length > 0 && echte.every((a) => a.status === tikModus) : straatVol;
                      return (
                        <button type="button" onClick={() => tikStraat(r)} disabled={echte.length === 0}
                          className={`ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors disabled:opacity-40 ${
                            aan ? (tikModus ? "bg-green-600 text-white" : "bg-brand-600 text-white") : (tikModus ? "border border-green-200 bg-green-50 text-green-700 hover:bg-green-100" : "border border-ink-200 bg-white text-ink-700 hover:bg-ink-50")}`}
                          title={tikModus ? (aan ? "Hele straat terug naar te doen" : "Hele straat op afgegooid") : (aan ? "Selectie van deze straat opheffen" : "Hele straat selecteren")}>
                          {aan ? <CheckSquare className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5" />} Hele straat
                        </button>
                      );
                    })()}
                    <button type="button" onClick={() => onOpenRonde(r.id)} title="Open ronde" className="shrink-0 rounded p-1 text-ink-300 hover:bg-ink-100 hover:text-ink-600"><ChevronRight className="h-4 w-4" /></button>
                  </div>
                  {/* Meerdere medewerkers in één opdracht (22-12-2026): per straat kies je wie hem loopt.
                      Een medewerker ziet alleen de straten die aan hem zijn gegeven. */}
                  {isLeiding && (
                    <div className="mb-1.5 flex items-center gap-2 text-xs text-ink-500">
                      <span className="shrink-0 font-semibold">Loopt:</span>
                      <WerknemerKiezer size="sm" values={toegewezenIds(r)} users={users}
                        onChange={(ids) => updateRonde(r.id, ids.length ? (r.status === "nieuw" ? { ...toewijzingPatch(ids), status: "toegewezen", toegewezenOp: nu() } : toewijzingPatch(ids)) : { toegewezenAan: undefined, extraToegewezen: undefined, status: r.status === "toegewezen" ? "nieuw" : r.status, toegewezenOp: undefined })}
                        leegLabel="Niemand" />
                      {(() => {
                        const door = [...new Set(r.adressen.map((x) => x.gegooidDoor).filter((x): x is string => !!x))];
                        return door.length ? <span className="truncate">· gegooid door {door.map((id) => users.find((u) => u.id === id)?.naam.split(" ")[0] ?? "?").join(", ")}</span> : null;
                      })()}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {sorteerAdr(r.adressen).map((a) => {
                      const geseld = sel.has(a.id);
                      const kleur = a.ontbreekt ? "bg-amber-100 text-amber-700"
                        : a.status === "Gegooid" ? "bg-green-500 text-white"
                        : a.status === "Blanco" ? "bg-sky-500 text-white"
                        : a.status === "Niet thuis" ? "bg-orange-200 text-orange-800"
                        : "bg-ink-100 text-ink-700 hover:bg-ink-200";
                      const titel = a.ontbreekt ? "Ontbrekend huisnummer" : a.status === "Blanco" ? "Blanco bezorgd" : a.status === "Gegooid" ? "Afgegooid" : "Te doen";
                      return (
                        <button key={a.id} type="button" onClick={() => tikAdres(a)} title={titel} className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${kleur} ${geseld ? "ring-2 ring-brand-500 ring-offset-1" : ""}`}>
                          {a.huisnummer}{a.toevoeging ? ` ${a.toevoeging}` : ""}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Legenda + handmatig adres toevoegen */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-500">
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-ink-200" /> Te doen</span>
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-green-500" /> Afgegooid</span>
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-amber-300" /> Geen nummer</span>
            </div>
            <button type="button" onClick={openToevoegen} className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-3 py-1.5 text-xs font-semibold text-ink-700 hover:bg-ink-50"><Plus className="h-3.5 w-3.5" /> Adres toevoegen</button>
          </div>
          {voegToe && (
            <div className="rounded-xl border border-ink-200 bg-ink-50/60 p-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-12">
                <input value={nieuw.straat} onChange={(e) => setNieuw((n) => ({ ...n, straat: e.target.value }))} placeholder="Straat" className="col-span-2 rounded-lg border border-ink-200 px-2.5 py-2 text-sm outline-none focus:border-brand-400 sm:col-span-4" />
                <input value={nieuw.huisnummer} onChange={(e) => setNieuw((n) => ({ ...n, huisnummer: e.target.value }))} onKeyDown={(e) => { if (e.key === "Enter") adresToevoegen(); }} placeholder="Nr" inputMode="numeric" className="rounded-lg border border-ink-200 px-2.5 py-2 text-sm outline-none focus:border-brand-400 sm:col-span-2" />
                <input value={nieuw.toevoeging} onChange={(e) => setNieuw((n) => ({ ...n, toevoeging: e.target.value }))} onKeyDown={(e) => { if (e.key === "Enter") adresToevoegen(); }} placeholder="Toev." className="rounded-lg border border-ink-200 px-2.5 py-2 text-sm outline-none focus:border-brand-400 sm:col-span-2" />
                <input value={nieuw.postcode} onChange={(e) => setNieuw((n) => ({ ...n, postcode: e.target.value }))} placeholder="Postcode" className="rounded-lg border border-ink-200 px-2.5 py-2 text-sm outline-none focus:border-brand-400 sm:col-span-2" />
                <input value={nieuw.plaats} onChange={(e) => setNieuw((n) => ({ ...n, plaats: e.target.value }))} placeholder="Plaats" className="col-span-2 rounded-lg border border-ink-200 px-2.5 py-2 text-sm outline-none focus:border-brand-400 sm:col-span-2" />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button type="button" onClick={adresToevoegen} disabled={!nieuw.straat.trim() || !nieuw.huisnummer.trim()} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-40"><Plus className="h-4 w-4" /> Toevoegen</button>
                <button type="button" onClick={() => setVoegToe(false)} className="rounded-lg px-3 py-2 text-sm font-medium text-ink-500 hover:bg-ink-100">Sluiten</button>
                <span className="text-xs text-ink-400">Straat + nummer is genoeg; postcode/plaats staan al ingevuld. Enter = toevoegen.</span>
              </div>
            </div>
          )}
        </div>
      </div>
      <Bevestig open={vraagBoek} titel="Opdracht afronden?" tekst={`Alle ${rondes.length} straten (${teBezorgen.length} adressen) van "${naam}" gaan ter controle naar de leidinggevende, die de opdracht bevestigt.${openA > 0 ? ` De ${openA} adres${openA === 1 ? "" : "sen"} die nog op "Te doen" ${openA === 1 ? "staat" : "staan"} worden meteen als afgegooid gemarkeerd.` : ""}`} bevestigLabel="Opdracht afronden" bevestigTone="brand" onBevestig={opdrachtAfronden} onAnnuleer={() => setVraagBoek(false)} />

      {/* Succes-melding ná het doorsturen */}
      {boekKlaar > 0 && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setBoekKlaar(0)} />
          <div className="relative w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-green-100"><Check className="h-7 w-7 text-green-600" /></div>
            <h3 className="mt-3 text-base font-bold text-ink-900">Opdracht afgerond ✓</h3>
            <p className="mt-1 text-sm text-ink-500">De map “{naam}” ({rondes.length} {rondes.length === 1 ? "straat" : "straten"} · {boekKlaar} adressen) is bevestigd aan de opdrachtgever en staat nu in het Archief (klaar om te factureren).</p>
            <button type="button" onClick={() => setBoekKlaar(0)} className="mt-4 rounded-lg bg-brand-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">Klaar</button>
          </div>
        </div>
      )}
    </div>
  );
}

// De balk boven de pagina. Dezelfde als bij Voorschouwen — één plek leren klikken is genoeg.
export function Brieven({ initieelRonde, initieelMap }: { initieelRonde?: string; initieelMap?: string }) {
  const { rondes, alleRondes, currentUser, updateRonde, users, bedrijf } = useApp();
  const [openId, setOpenId] = useState<string | null>(initieelRonde ?? null);
  const [mapDetail, setMapDetail] = useState<string | null>(initieelMap ?? null); // geopende map-detailpagina
  const [nieuw, setNieuw] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [prullenOpen, setPrullenOpen] = useState(false);
  // Drie beelden op dezelfde gegevens: waar wordt aan gewerkt, wat kan naar Stedin, en wat is
  // afgehandeld. Zelfde balk als bij Voorschouwen, zodat je niet per pagina hoeft te leren waar
  // je moet klikken.
  const [tab, setTab] = useState<"overzicht" | "stedin" | "archief">("overzicht");
  // Boekhouding/Archief: de losse straten van een opdracht pas tonen als je erop klikt.
  const [uitgeklapt, setUitgeklapt] = useState<Set<string>>(new Set());
  const klapUit = (k: string) => setUitgeklapt((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });

  const isLeiding = currentUser?.rol === "eigenaar" || currentUser?.rol === "beheer" || currentUser?.rol === "hr";
  const zichtbaar = (isLeiding
    ? rondes
    : rondes.filter((r) => isToegewezen(r, currentUser?.id))
  ).filter((r) => !r.gearchiveerd && !r.verwijderd);

  // De filterbalk hoort boven élke return te staan: hooks moeten bij iedere render in dezelfde
  // volgorde draaien. Stond hij lager, dan sloeg React hem over zodra je een map opende — en dat
  // gaf een wit scherm.
  const filter = useProjectFilter(zichtbaar, {
    datum: (r) => peildatum(r) || r.aangemaakt,
    isOpen: isOpenRonde,
    standaard: "week",
    telSleutel: (r) => r.mapNaam || r.id, // per opdracht (map) tellen, zoals de lijst ze toont
  });

  if (!currentUser) return null;

  // Verwijderde mappen — zacht verwijderd: weg uit het overzicht maar bewaard in de database, terug te zetten.
  const verwijderdeMappen: { naam: string; items: Brievenronde[] }[] = [];
  if (isLeiding) {
    for (const r of alleRondes) {
      if (!r.verwijderd || !r.mapNaam) continue;
      let m = verwijderdeMappen.find((x) => x.naam === r.mapNaam);
      if (!m) { m = { naam: r.mapNaam, items: [] }; verwijderdeMappen.push(m); }
      m.items.push(r);
    }
  }
  const herstelMap = (items: Brievenronde[]) => items.forEach((r) => updateRonde(r.id, { verwijderd: false, verwijderdOp: undefined }));

  // Klaar voor Stedin: mappen die met de knop "Naar boekhouding" zijn doorgestuurd en nog niet
  // gefactureerd zijn. Dit is dus geen apart vinkje maar precies de stand die die knop al zet —
  // anders zou je twee dingen bijhouden die uit de pas kunnen gaan lopen.
  const klaarRondes = (isLeiding ? rondes : rondes.filter((r) => isToegewezen(r, currentUser?.id)))
    .filter((r) => !r.gearchiveerd && !r.verwijderd && r.boekhouding === "te_factureren");
  const archiefRondes = (isLeiding ? rondes : rondes.filter((r) => isToegewezen(r, currentUser?.id)))
    .filter((r) => r.gearchiveerd && !r.verwijderd);

  // Rondes uit dezelfde aanlevering horen bij elkaar; los ze anders per straat.
  const perMap = (lijst: Brievenronde[]) => {
    const uit: { naam: string; items: Brievenronde[] }[] = [];
    for (const r of lijst) {
      const naam = r.mapNaam || r.straat;
      let m = uit.find((x) => x.naam === naam);
      if (!m) { m = { naam, items: [] }; uit.push(m); }
      m.items.push(r);
    }
    return uit.sort((a, b) => a.naam.localeCompare(b.naam, "nl"));
  };
  const nu = () => new Date().toISOString();
  const archiveer = (items: Brievenronde[]) => items.forEach((r) => updateRonde(r.id, { gearchiveerd: true, gearchiveerdOp: nu() }));
  // Gefactureerd: de map is de deur uit én op de rekening gezet, dus hij mag meteen het archief in.
  const gefactureerd = (items: Brievenronde[]) => items.forEach((r) => updateRonde(r.id, {
    boekhouding: "gefactureerd", gefactureerdOp: nu(), gearchiveerd: true, gearchiveerdOp: nu(),
  }));
  const terugUitArchief = (items: Brievenronde[]) => items.forEach((r) => updateRonde(r.id, { gearchiveerd: false, gearchiveerdOp: undefined }));

  if (nieuw) return <NieuweRonde onKlaar={(m) => { setNieuw(false); if (m) setMapDetail(m); }} />;

  const open = zichtbaar.find((r) => r.id === openId);
  if (open) return <RondeDetail ronde={open} onTerug={() => setOpenId(null)} />;

  // Map-detailpagina: de hele map op een eigen pagina, in plaats van uitklappen in het overzicht.
  // Open je van daaruit een straat, dan valt de RondeDetail hierboven ervoor — en "terug" brengt je
  // vanzelf weer in de map, want mapDetail blijft staan.
  const mapRondes = mapDetail ? zichtbaar.filter((r) => r.mapNaam === mapDetail) : [];
  if (mapDetail && mapRondes.length > 0)
    return <MapDetail naam={mapDetail} rondes={mapRondes} isLeiding={isLeiding} onOpenRonde={setOpenId} onTerug={() => setMapDetail(null)} />;

  // Samenvatting + groeperen per week (zelfde layout als TAUW)
  const vandaag = vandaagISO();
  // Per opdracht (map): lopend = er is al iets gegooid of een straat staat klaar; komend = nog niets aan begonnen.
  // De tellers volgen wat er in beeld is (gekozen week/maand/…), zodat ze kloppen met de lijst eronder (29-12-2026).
  const openOpdrachten = perMap(filter.zichtbaar.filter((r) => !r.boekhouding)).filter((m) => m.items.some(isOpenRonde));
  const isBegonnen = (m: { items: Brievenronde[] }) => m.items.some((r) => !isOpenRonde(r) || r.adressen.some((a) => a.status !== "Te doen"));
  const projLopend = openOpdrachten.filter(isBegonnen).length;
  const projKomend = openOpdrachten.length - projLopend;
  const gesorteerd = [...filter.zichtbaar].sort((a, b) => {
    const pa = peildatum(a), pb = peildatum(b);
    if (pa !== pb) return pa < pb ? -1 : 1;
    return a.straat.localeCompare(b.straat, "nl");
  });
  // Rondes uit dezelfde import (mapNaam) groeperen we als één map; daarna alles per week sorteren —
  // maps én losse rondes komen in de week van hun (vroegste) peildatum.
  const mappen: { naam: string; items: Brievenronde[] }[] = [];
  const losse: Brievenronde[] = [];
  for (const r of gesorteerd) {
    if (r.mapNaam) {
      let m = mappen.find((x) => x.naam === r.mapNaam);
      if (!m) { m = { naam: r.mapNaam, items: [] }; mappen.push(m); }
      m.items.push(r);
    } else losse.push(r);
  }
  type Week = { key: string; label: string; mappen: { naam: string; items: Brievenronde[] }[]; rondes: Brievenronde[] };
  const weken: Week[] = [];
  const weekVoor = (key: string): Week => { let w = weken.find((x) => x.key === key); if (!w) { w = { key, label: weekLabel(key), mappen: [], rondes: [] }; weken.push(w); } return w; };
  for (const m of mappen) {
    const peil = m.items.map(peildatum).sort()[0] || "";
    weekVoor(weekStartISO(peil) || "zonder").mappen.push(m);
  }
  for (const r of losse) weekVoor(weekStartISO(peildatum(r)) || "zonder").rondes.push(r);
  // Weken met open werk komen bovenaan (dan chronologisch); "zonder datum" altijd als laatste.
  const weekHeeftOpen = (w: Week) => w.rondes.some(isOpenRonde) || w.mappen.some((m) => m.items.some(isOpenRonde));
  weken.sort((a, b) => {
    const oa = weekHeeftOpen(a) ? 0 : 1, ob = weekHeeftOpen(b) ? 0 : 1;
    if (oa !== ob) return oa - ob;
    return a.key === "zonder" ? 1 : b.key === "zonder" ? -1 : a.key.localeCompare(b.key);
  });
  // Eén ronde-kaart (hergebruikt in de import-mappen én in de week-groepen).
  const rondeKaart = (r: Brievenronde) => {
    const teBezorgen = r.adressen.filter((a) => !a.ontbreekt);
    const gegooid = teBezorgen.filter((a) => a.status === "Gegooid").length;
    const pct = teBezorgen.length ? Math.round((gegooid / teBezorgen.length) * 100) : 0;
    const bedrijven = r.adressen.filter((a) => a.type === "bedrijf" && !a.ontbreekt).length;
    const openA = teBezorgen.length - gegooid;
    const teLaat = !!r.deadline && r.deadline < vandaag && r.status !== "verstuurd";
    return (
      <div key={r.id} onClick={() => setOpenId(r.id)} className="cursor-pointer rounded-2xl border border-ink-200 bg-white p-4 text-left shadow-card transition-shadow hover:shadow-cardhover">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-brand-50 p-2.5 text-brand-600"><MapPin className="h-5 w-5" /></div>
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold text-ink-900">{r.straat}</div>
            <div className="truncate text-xs text-ink-500">{[r.plaats, `${teBezorgen.length} adressen`, bedrijven > 0 ? `${bedrijven} bedrijf` : ""].filter(Boolean).join(" · ")}</div>
          </div>
          <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
          <ChevronRight className="h-5 w-5 shrink-0 text-ink-300" />
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 text-xs">
          <span className="text-ink-500">{gegooid}/{teBezorgen.length} gegooid{r.status !== "verstuurd" ? ` · ${openA} open` : ""}</span>
          {r.deadline && <span className={`inline-flex items-center gap-1 font-semibold ${teLaat ? "text-red-600" : "text-ink-500"}`}><CalendarClock className="h-3.5 w-3.5" /> {teLaat ? "Te laat" : datumKort(r.deadline)}</span>}
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-ink-100">
          <div className="h-full rounded-full bg-green-500" style={{ width: `${pct}%` }} />
        </div>
      </div>
    );
  };

  // ── Klaar voor Stedin ──
  if (tab === "stedin") {
    const groepen = perMap(klaarRondes);
    return (
      <div className="space-y-5">
        <WerkTabs tab={tab} setTab={setTab} klaar={perMap(klaarRondes).length} archief={perMap(archiefRondes).length} stedinLabel="Archief" zonderArchief />
        <div className="flex items-start gap-3">
          <PaginaIcoon />
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-ink-900 sm:text-xl">Archief</h2>
          <p className="text-sm text-ink-500">Opdrachten die volledig zijn afgegooid en bevestigd, met hun documenten. De administratie factureert ze vanuit hier.</p>
        </div>
        </div>
        {groepen.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-ink-300 bg-white p-10 text-center">
            <Send className="mx-auto h-9 w-9 text-ink-300" />
            <p className="mt-3 text-sm text-ink-500">Nog niets doorgestuurd. Open een map die helemaal is afgegooid en klik op <b>Naar boekhouding</b>; dan komt hij hier vanzelf te staan.</p>
          </div>
        ) : groepen.map((m) => (
          <div key={m.naam} className="overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-card">
            <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600"><Folder className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold text-ink-900">{m.naam}</div>
                <div className="text-xs text-ink-500">
                  {m.items.length} {m.items.length === 1 ? "straat" : "straten"} · <b>{m.items.reduce((n, r) => n + r.adressen.filter((a) => !a.ontbreekt).length, 0)} adressen te factureren</b>
                  {m.items[0]?.pdNummer ? ` · ${pdTekst(m.items[0].pdNummer)}` : ""}
                  {gegooidOpLabel(m.items) ? ` · ${gegooidOpLabel(m.items)}` : ""}
                  {m.items[0]?.doorgestuurdOp ? ` · doorgestuurd ${datumKort(m.items[0].doorgestuurdOp.slice(0, 10))}` : ""}
                </div>
              </div>
              {/* Mobiel: knoppen op een eigen regel over de volle breedte, zodat de tekst ernaast niet wordt platgedrukt. */}
              <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:shrink-0">
                <button type="button" onClick={() => gefactureerd(m.items)}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">
                  <Receipt className="h-4 w-4" /> Gefactureerd
                </button>
                <button type="button" onClick={() => archiveer(m.items)}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-ink-200 bg-white px-4 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50">
                  <CheckCircle2 className="h-4 w-4" /> Alleen archiveren
                </button>
              </div>
            </div>
            <button type="button" onClick={() => klapUit("b:" + m.naam)} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-semibold text-ink-600 hover:bg-ink-50">
              <ChevronDown className={`h-4 w-4 shrink-0 text-ink-400 transition-transform ${uitgeklapt.has("b:" + m.naam) ? "rotate-180" : ""}`} />
              {uitgeklapt.has("b:" + m.naam) ? "Straten verbergen" : `${m.items.length} ${m.items.length === 1 ? "straat" : "straten"} tonen`}
            </button>
            {uitgeklapt.has("b:" + m.naam) && (
            <div className="divide-y divide-ink-50">
              {m.items.map((r) => (
                <button key={r.id} type="button" onClick={() => setOpenId(r.id)} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm hover:bg-ink-50">
                  <MapPin className="h-4 w-4 shrink-0 text-ink-400" />
                  <span className="min-w-0 flex-1 truncate text-ink-800">{r.straat}{r.plaats ? `, ${r.plaats}` : ""}</span>
                  <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
                  <ChevronRight className="h-4 w-4 shrink-0 text-ink-300" />
                </button>
              ))}
            </div>
            )}
          </div>
        ))}
      </div>
    );
  }

  // ── Archief ──
  if (tab === "archief") {
    const groepen = perMap(archiefRondes);
    return (
      <div className="space-y-5">
        <WerkTabs tab={tab} setTab={setTab} klaar={perMap(klaarRondes).length} archief={perMap(archiefRondes).length} stedinLabel="Archief" zonderArchief />
        <div className="flex items-start gap-3">
          <PaginaIcoon />
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-ink-900 sm:text-xl">Archief</h2>
          <p className="text-sm text-ink-500">Afgehandeld werk. Alles blijft bewaard in de database — terugzetten kan altijd.</p>
        </div>
        </div>
        {groepen.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-ink-300 bg-white p-10 text-center">
            <Archive className="mx-auto h-9 w-9 text-ink-300" />
            <p className="mt-3 text-sm text-ink-500">Nog niets gearchiveerd.</p>
          </div>
        ) : groepen.map((m) => (
          <div key={m.naam} className="overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-card">
            <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ink-100 text-ink-500"><Archive className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold text-ink-900">{m.naam}</div>
                <div className="truncate text-xs text-ink-500">
                  {m.items.length} {m.items.length === 1 ? "straat" : "straten"}
                  {m.items[0]?.gearchiveerdOp ? ` · gearchiveerd ${datumKort(m.items[0].gearchiveerdOp.slice(0, 10))}` : ""}
                </div>
              </div>
              {/* Document (15-12-2026): de straten van deze opdracht als Excel. */}
              <DocumentKnop label="Excel" onClick={() => exporteerDocumentenExcel(m.items.map((r) => ({
                Straat: r.straat, Plaats: r.plaats, "PD-nummer": pdTekst(r.pdNummer), Adressen: r.adressen.filter((a) => !a.ontbreekt).length,
                Bezorger: users.find((u) => u.id === r.toegewezenAan)?.naam ?? "", "Gegooid op": r.verstuurdOp ? new Date(r.verstuurdOp).toLocaleDateString("nl-NL") : "",
              })), { bedrijfsnaam: bedrijf.naam, titel: `Brieven ${m.naam}`, bestandsnaam: `Brieven_${m.naam.replace(/[^\w-]+/g, "_")}`, opsteller: currentUser?.naam })} />
              <button type="button" onClick={() => terugUitArchief(m.items)}
                className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-lg sm:w-auto border border-ink-200 bg-white px-4 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50">
                <RotateCcw className="h-4 w-4" /> Terugzetten
              </button>
            </div>
            <button type="button" onClick={() => klapUit("a:" + m.naam)} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-semibold text-ink-600 hover:bg-ink-50">
              <ChevronDown className={`h-4 w-4 shrink-0 text-ink-400 transition-transform ${uitgeklapt.has("a:" + m.naam) ? "rotate-180" : ""}`} />
              {uitgeklapt.has("a:" + m.naam) ? "Straten verbergen" : `${m.items.length} ${m.items.length === 1 ? "straat" : "straten"} tonen`}
            </button>
            {uitgeklapt.has("a:" + m.naam) && (
            <div className="divide-y divide-ink-50">
              {m.items.map((r) => (
                <button key={r.id} type="button" onClick={() => setOpenId(r.id)} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm hover:bg-ink-50">
                  <MapPin className="h-4 w-4 shrink-0 text-ink-400" />
                  <span className="min-w-0 flex-1 truncate text-ink-800">{r.straat}{r.plaats ? `, ${r.plaats}` : ""}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-ink-300" />
                </button>
              ))}
            </div>
            )}
          </div>
        ))}

        {/* Verwijderde mappen. Ze staan hier en niet op het overzicht: verwijderd werk hoort niet
            in beeld bij het werk dat nog moet gebeuren. De gegevens blijven gewoon in de database
            staan, dus terugzetten kan altijd. */}
      {isLeiding && verwijderdeMappen.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-card">
          <button type="button" onClick={() => setPrullenOpen((o) => !o)} className="flex w-full items-center gap-2 px-4 py-3 text-left hover:bg-ink-50">
            <span className="shrink-0 rounded-lg bg-ink-100 p-2.5 text-ink-500"><Trash2 className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-ink-900">Verwijderde mappen</div>
              <div className="text-xs text-ink-500">{verwijderdeMappen.length} {verwijderdeMappen.length === 1 ? "map" : "mappen"} · bewaard in de database, terug te zetten</div>
            </div>
            <ChevronDown className={`h-5 w-5 shrink-0 text-ink-400 transition-transform ${prullenOpen ? "rotate-180" : ""}`} />
          </button>
          {prullenOpen && (
            <div className="space-y-2 border-t border-ink-100 p-4">
              {verwijderdeMappen.map((m) => {
                const adr = m.items.flatMap((r) => r.adressen.filter((a) => !a.ontbreekt)).length;
                const verwOp = m.items.find((r) => r.verwijderdOp)?.verwijderdOp;
                return (
                  <div key={m.naam} className="flex flex-wrap items-center gap-2 rounded-xl border border-ink-200 bg-ink-50/50 px-3 py-2.5">
                    <Folder className="h-4 w-4 shrink-0 text-ink-400" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-ink-800">{m.naam}</div>
                      <div className="truncate text-xs text-ink-500">{m.items.length} {m.items.length === 1 ? "straat" : "straten"} · {adr} adressen{verwOp ? ` · verwijderd op ${datumKort(verwOp)}` : ""}</div>
                    </div>
                    <button type="button" onClick={() => herstelMap(m.items)} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-3 py-1.5 text-xs font-semibold text-ink-700 hover:bg-ink-50"><RotateCcw className="h-3.5 w-3.5" /> Terugzetten</button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      </div>
    );
  }

  return (
    <div className="space-y-3 sm:space-y-6">
      <WerkTabs tab={tab} setTab={setTab} klaar={perMap(klaarRondes).length} archief={perMap(archiefRondes).length} stedinLabel="Archief" zonderArchief />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <PaginaIcoon />
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-ink-900 sm:text-xl">Brieven</h2>
          <p className="text-sm text-ink-500">Looproutes, ontbrekende huisnummers en bedrijfspanden.</p>
        </div>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:min-w-[440px]">
          <NieuwKnop titel="Nieuwe ronde" sub="brieven bezorgen" onClick={() => setNieuw(true)} />
          <ExcelKnop titel="Brieven-PDF" sub="importeren" icoon={FileUp} onClick={() => setScanOpen(true)} />
        </div>
      </div>
      <BestandScanModal open={scanOpen} projectId="" projectNaam="Brieven" onSluit={() => setScanOpen(false)} />


      {zichtbaar.length === 0 ? (
        <Card className="p-10 text-center">
          <Mailbox className="mx-auto h-10 w-10 text-ink-300" />
          <p className="mt-3 text-sm text-ink-500">
            Nog geen brievenrondes. Klik op <span className="font-medium">Brieven-PDF importeren</span> om de Stedin-afschakelbrieven in te lezen, of op <span className="font-medium">Nieuwe ronde</span> om handmatig te beginnen.
          </p>
        </Card>
      ) : (
        <div className="space-y-3 sm:space-y-6">
          {filter.balk}

          {/* Eén-oogopslag-samenvatting van wat er openstaat */}
          <div className="flex flex-wrap gap-3">
            <div className="rounded-xl border border-ink-200 bg-white px-4 py-2.5 shadow-card">
              <div className="text-lg font-bold text-ink-900">{projLopend}</div>
              <div className="text-xs text-ink-500">{projLopend === 1 ? "project nog lopend" : "projecten nog lopend"}</div>
            </div>
            <div className="rounded-xl border border-ink-200 bg-white px-4 py-2.5 shadow-card">
              <div className="text-lg font-bold text-ink-900">{projKomend}</div>
              <div className="text-xs text-ink-500">{projKomend === 1 ? "project nog komend" : "projecten nog komend"}</div>
            </div>
          </div>

          {weken.map((g) => {
            const alle = [...g.mappen.flatMap((m) => m.items), ...g.rondes];
            const openInWeek = alle.filter(isOpenRonde).length;
            return (
              <div key={g.key}>
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-ink-700">{g.label}</h3>
                  <span className="text-xs font-medium text-ink-500">{openInWeek} open · {alle.length} {alle.length === 1 ? "straat" : "straten"}</span>
                </div>
                <div className="space-y-3">
                  {g.mappen.map((m) => (
                    <MapRij key={`map-${m.naam}`} naam={m.naam} rondes={m.items} isLeiding={isLeiding} onOpen={() => setMapDetail(m.naam)} />
                  ))}
                  {g.rondes.length > 0 && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {g.rondes.map((r) => rondeKaart(r))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

    </div>
  );
}
