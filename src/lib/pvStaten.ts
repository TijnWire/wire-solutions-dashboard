// Goedkeuringsroute van facturen (29-12-2026).
// ─────────────────────────────────────────────────────────────────────────────
// Route: factuur → ter goedkeuring naar de opdrachtgever → die zet er een SIN-nummer op en stuurt hem
// terug → Rox mailt de goedgekeurde factuur naar Stedin → betaald. Blijft het SIN-nummer uit, dan krijgt
// de opdrachtgever elke 14 dagen een herinnering; is de factuur ingediend maar niet betaald, dan krijgt
// de financiële administratie van Stedin elke 14 dagen een betalingsherinnering.
// (De bestandsnaam is historisch: vroeger heette dit de "PV-staat bij de projectleider".)

import type { Brievenronde, Factuur, PvStaat } from "./types";

export const HERINNER_DAGEN = 14;

export type PvFase = "geen" | "wacht" | "afgekeurd" | "goedgekeurd" | "administratie" | "betaald";

export const vandaagISO = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
const dag = (iso: string) => new Date(iso.slice(0, 10) + "T12:00:00");
export const dagenTussen = (van: string, tot: string) => Math.round((dag(tot).getTime() - dag(van).getTime()) / 864e5);
export const plusDagen = (iso: string, n: number) => { const d = dag(iso); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const datumNL = (iso?: string) => (iso ? dag(iso).toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric" }) : "");

export function pvFase(f: Factuur): PvFase {
  if (f.status === "Betaald") return "betaald";
  if (!f.pv?.verstuurdOp) return "geen";
  if (f.pv.naarAdministratieOp) return "administratie";
  if (f.pv.code || f.pv.goedgekeurdOp) return "goedgekeurd";
  if (f.pv.afgekeurdOp) return "afgekeurd";
  return "wacht";
}

// Laatste contactmoment met de opdrachtgever (verzonden factuur of laatste herinnering).
export const laatsteContact = (pv: PvStaat) => [pv.verstuurdOp, ...(pv.herinneringen ?? [])].filter(Boolean).sort().pop() ?? pv.verstuurdOp;
export const volgendeHerinnering = (pv: PvStaat) => plusDagen(laatsteContact(pv), HERINNER_DAGEN);
export const herinneringNodig = (f: Factuur, vandaag = vandaagISO()) => pvFase(f) === "wacht" && !!f.pv && volgendeHerinnering(f.pv) <= vandaag;

// Vervaldatum bij Stedin: vanaf het moment dat de goedgekeurde factuur daar is ingediend.
export const vervaldatum = (f: Factuur) => plusDagen(f.pv?.naarAdministratieOp ?? f.datum, f.betaaltermijn ?? 14);

// Eerder gebruikte opdrachtgevers (naam + e-mail) uit facturen én brievenrondes, voor snelle keuze.
export function bekendeOpdrachtgevers(facturen: Factuur[], rondes: Brievenronde[] = []): { naam: string; email: string }[] {
  const m = new Map<string, { naam: string; email: string }>();
  const zet = (naam?: string, email?: string) => { if (email?.trim()) m.set(email.trim().toLowerCase(), { naam: (naam ?? "").trim(), email: email.trim() }); };
  for (const f of facturen) { zet(f.pv?.projectleider, f.pv?.email); zet(f.opdrachtgever?.naam, f.opdrachtgever?.email); }
  for (const r of rondes) zet(r.opdrachtgever?.naam, r.opdrachtgever?.email);
  return [...m.values()].sort((a, b) => a.naam.localeCompare(b.naam, "nl"));
}
// Oude naam, nog gebruikt in de PV-weergave.
export const bekendeProjectleiders = (facturen: Factuur[]) => bekendeOpdrachtgevers(facturen);
