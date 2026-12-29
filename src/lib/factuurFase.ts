// Stappen van een factuur (29-12-2026) — één duidelijke stand per factuur:
//   Aangemaakt → Verstuurd (ligt ter goedkeuring bij de opdrachtgever) → Goedgekeurd (SIN-nummer binnen)
//   of Afgekeurd → Bij financiële administratie → Betaald.
// De stand volgt uit de datums in `pv` (de goedkeuringsroute) en de status. Oude facturen met een
// handmatige fase of PV-staat worden bij het lezen omgezet; er gaat niets verloren.
import type { Factuur, FactuurFase, FactuurStatus, PvStaat } from "./types";
import { vandaagISO, plusDagen } from "./pvStaten";

export const FACTUUR_FASES: FactuurFase[] = ["Aangemaakt", "Verstuurd", "Goedgekeurd", "Afgekeurd", "Bij financiële administratie", "Betaald"];

export const FASE_KLEUR: Record<FactuurFase, { dot: string; badge: string }> = {
  Aangemaakt: { dot: "bg-slate-400", badge: "bg-slate-100 text-slate-700 ring-slate-200" },
  Verstuurd: { dot: "bg-amber-500", badge: "bg-amber-50 text-amber-800 ring-amber-200" },
  Goedgekeurd: { dot: "bg-blue-500", badge: "bg-blue-50 text-blue-700 ring-blue-200" },
  Afgekeurd: { dot: "bg-red-500", badge: "bg-red-50 text-red-700 ring-red-200" },
  "Bij financiële administratie": { dot: "bg-sky-500", badge: "bg-sky-50 text-sky-700 ring-sky-200" },
  Betaald: { dot: "bg-emerald-500", badge: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
};

// Vast crediteurennummer van WIRE Solutions bij Stedin — op elke nieuwe factuur (en pdf).
export const CREDITEURENNUMMER = "30771";

// SIN-nummer: goedkeuringsnummer van de opdrachtgever, precies 11 cijfers. Altijd als tekst bewaren
// (voorloopnullen!). Spaties die iemand intikt of plakt halen we weg; al het andere maakt hem ongeldig.
export const schoonSin = (s: string) => s.replace(/\s+/g, "");
export const isGeldigSin = (s?: string) => !!s && /^\d{11}$/.test(schoonSin(s));

export const HERINNER_DAGEN = 14;

export function faseVan(f: Factuur): FactuurFase {
  if (f.status === "Betaald") return "Betaald";
  const pv = f.pv;
  if (pv?.naarAdministratieOp) return "Bij financiële administratie";
  if (pv && (pv.code || pv.goedgekeurdOp)) return "Goedgekeurd";
  if (pv?.afgekeurdOp) return "Afgekeurd";
  if (pv?.verstuurdOp) return "Verstuurd";
  // Oude gegevens zonder PV-staat: de oude fase/status vertalen.
  const oud = f.fase as string | undefined;
  if (oud === "Bij administratie") return "Bij financiële administratie";
  if (oud === "PV-staat retour") return "Goedgekeurd";
  if (oud === "PV-staat bij projectleider" || oud === "Verstuurd" || f.status === "Verstuurd") return "Verstuurd";
  return "Aangemaakt";
}

// De oude status loopt mee, zodat dashboard en rapportage blijven kloppen.
export function statusVoorFase(fase: FactuurFase): FactuurStatus {
  if (fase === "Aangemaakt") return "Concept";
  if (fase === "Betaald") return "Betaald";
  return "Verstuurd";
}

export type StapDatum = { fase: FactuurFase; datum?: string };
// Datum van elke statuswijziging, voor de tijdlijn bij de factuur.
export function stapDatums(f: Factuur): StapDatum[] {
  const pv = f.pv;
  const uit: StapDatum[] = [{ fase: "Aangemaakt", datum: f.aangemaaktOp ?? f.datum }];
  if (pv?.verstuurdOp) uit.push({ fase: "Verstuurd", datum: pv.verstuurdOp });
  if (pv?.afgekeurdOp && !(pv.code || pv.goedgekeurdOp)) uit.push({ fase: "Afgekeurd", datum: pv.afgekeurdOp });
  if (pv?.code || pv?.goedgekeurdOp) uit.push({ fase: "Goedgekeurd", datum: pv?.goedgekeurdOp });
  if (pv?.naarAdministratieOp) uit.push({ fase: "Bij financiële administratie", datum: pv.naarAdministratieOp });
  if (f.status === "Betaald") uit.push({ fase: "Betaald", datum: f.betaaldOp });
  return uit;
}

// Opdrachtgever van een factuur: eigen veld, anders uit de goedkeuringsroute.
export function opdrachtgeverVan(f: Factuur): { naam: string; email: string } | undefined {
  if (f.opdrachtgever?.email) return f.opdrachtgever;
  if (f.pv?.email) return { naam: f.pv.projectleider, email: f.pv.email };
  return undefined;
}

// ── Herinneringen ── elke 2 weken zolang de stap openstaat (de server verstuurt ze; hier rekenen we
// voor het scherm uit wanneer de laatste ging en wanneer de volgende komt).
export function laatsteGoedkeuringContact(pv: PvStaat) {
  return [pv.verstuurdOp, ...(pv.herinneringen ?? [])].filter(Boolean).sort().pop() ?? pv.verstuurdOp;
}
export function laatsteBetaalContact(pv: PvStaat) {
  return [pv.naarAdministratieOp ?? "", ...(pv.betaalHerinneringen ?? [])].filter(Boolean).sort().pop() ?? "";
}
export function herinneringInfo(f: Factuur): { soort: "goedkeuring" | "betaling"; laatste?: string; volgende: string } | null {
  const fase = faseVan(f);
  const pv = f.pv;
  if (!pv) return null;
  if (fase === "Verstuurd") {
    const h = pv.herinneringen ?? [];
    return { soort: "goedkeuring", laatste: h.length ? [...h].sort().pop() : undefined, volgende: plusDagen(laatsteGoedkeuringContact(pv), HERINNER_DAGEN) };
  }
  if (fase === "Bij financiële administratie") {
    const h = pv.betaalHerinneringen ?? [];
    return { soort: "betaling", laatste: h.length ? [...h].sort().pop() : undefined, volgende: plusDagen(laatsteBetaalContact(pv), HERINNER_DAGEN) };
  }
  return null;
}

// ── Wijzigingen per stap ──
const basisPv = (f: Factuur): PvStaat => {
  const og = opdrachtgeverVan(f);
  return { ...(f.pv ?? {}), projectleider: f.pv?.projectleider ?? og?.naam ?? "", email: f.pv?.email ?? og?.email ?? "", verstuurdOp: f.pv?.verstuurdOp ?? "" };
};

export function naarVerstuurd(f: Factuur, datum = vandaagISO()): Partial<Factuur> {
  // Opnieuw versturen na afkeuring: de afkeuring blijft in de historie maar telt niet meer als stand.
  const pv = { ...basisPv(f), verstuurdOp: datum, afgekeurdOp: undefined, afkeurReden: f.pv?.afkeurReden };
  return { pv, status: "Verstuurd", fase: undefined };
}
export function naarGoedgekeurd(f: Factuur, sin: string, datum: string, bestand?: { data: string; naam: string }): Partial<Factuur> {
  const pv: PvStaat = { ...basisPv(f), verstuurdOp: f.pv?.verstuurdOp || datum, code: schoonSin(sin), goedgekeurdOp: datum, afgekeurdOp: undefined };
  if (bestand) { pv.goedgekeurdBestand = bestand.data; pv.goedgekeurdBestandsnaam = bestand.naam; }
  return { pv, status: "Verstuurd", fase: undefined };
}
export function naarAfgekeurd(f: Factuur, reden: string, datum = vandaagISO()): Partial<Factuur> {
  return { pv: { ...basisPv(f), verstuurdOp: f.pv?.verstuurdOp || datum, afgekeurdOp: datum, afkeurReden: reden.trim() || undefined }, status: "Verstuurd", fase: undefined };
}
export function naarIngediend(f: Factuur, datum = vandaagISO()): Partial<Factuur> {
  if (!isGeldigSin(f.pv?.code)) throw new Error("Zonder geldig SIN-nummer (11 cijfers) kan de factuur niet naar Stedin.");
  return { pv: { ...basisPv(f), naarAdministratieOp: datum }, status: "Verstuurd", fase: undefined };
}
export function naarBetaald(datum = vandaagISO()): Partial<Factuur> {
  return { status: "Betaald", betaaldOp: datum, fase: undefined };
}
