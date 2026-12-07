// PV-staten — goedkeuring van facturen door de projectleider bij Stedin.
// ─────────────────────────────────────────────────────────────────────────────
// Route: factuur → PV-staat naar de projectleider → goedkeuringscode terug → factuur (met code) naar de
// financiële administratie → betaald. Blijft de code uit, dan krijgt de projectleider elke 14 dagen een
// herinnering. Zo ziet de boekhouding in één oogopslag wat nog wacht op goedkeuring en wat al bij de
// administratie ligt.

import type { Factuur, PvStaat } from "./types";
import { factuurTotalen, euro } from "./factuurPdf";

export const HERINNER_DAGEN = 14;

export type PvFase = "geen" | "wacht" | "goedgekeurd" | "administratie" | "betaald";

export const vandaagISO = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
const dag = (iso: string) => new Date(iso.slice(0, 10) + "T12:00:00");
export const dagenTussen = (van: string, tot: string) => Math.round((dag(tot).getTime() - dag(van).getTime()) / 864e5);
export const plusDagen = (iso: string, n: number) => { const d = dag(iso); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const datumNL = (iso?: string) => (iso ? dag(iso).toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric" }) : "");

export function pvFase(f: Factuur): PvFase {
  if (!f.pv) return "geen";
  if (f.status === "Betaald") return "betaald";
  if (!f.pv.code && !f.pv.goedgekeurdOp) return "wacht";
  if (!f.pv.naarAdministratieOp) return "goedgekeurd";
  return "administratie";
}

// Laatste contactmoment met de projectleider (verzonden PV-staat of laatste herinnering).
export const laatsteContact = (pv: PvStaat) => [pv.verstuurdOp, ...(pv.herinneringen ?? [])].filter(Boolean).sort().pop() ?? pv.verstuurdOp;
export const volgendeHerinnering = (pv: PvStaat) => plusDagen(laatsteContact(pv), HERINNER_DAGEN);
export const herinneringNodig = (f: Factuur, vandaag = vandaagISO()) => pvFase(f) === "wacht" && !!f.pv && volgendeHerinnering(f.pv) <= vandaag;

// Vervaldatum bij de administratie: vanaf het moment dat de factuur (met code) daar is ingediend.
export const vervaldatum = (f: Factuur) => plusDagen(f.pv?.naarAdministratieOp ?? f.datum, f.betaaltermijn ?? 14);

// Bekende projectleiders uit eerdere PV-staten (voor snelle keuze).
export function bekendeProjectleiders(facturen: Factuur[]): { naam: string; email: string }[] {
  const m = new Map<string, { naam: string; email: string }>();
  for (const f of facturen) if (f.pv?.email) m.set(f.pv.email.toLowerCase(), { naam: f.pv.projectleider, email: f.pv.email });
  return [...m.values()].sort((a, b) => a.naam.localeCompare(b.naam, "nl"));
}

const kop = (f: Factuur) => [f.pdNummer, `factuur ${f.nummer}`].filter(Boolean).join(" · ");
const omschrijving = (f: Factuur) => f.regels.map((r) => r.omschrijving).filter(Boolean).slice(0, 3).join("; ");

export function pvVerzoekMail(f: Factuur, pv: Pick<PvStaat, "projectleider" | "email">): string {
  const t = factuurTotalen(f);
  const onderwerp = `Goedkeuring PV-staat — ${kop(f)}`;
  const tekst =
    `Beste ${pv.projectleider || "projectleider"},\n\n` +
    `Hierbij ontvangt u de PV-staat bij ${kop(f)} van ${datumNL(f.datum)}` +
    (omschrijving(f) ? ` (${omschrijving(f)})` : "") + `, voor een bedrag van ${euro(t.subtotaal)} excl. btw.\n\n` +
    `Wilt u deze binnen Stedin laten goedkeuren en ons de goedkeuringscode toesturen? Met die code kunnen wij de factuur direct indienen bij de financiële administratie.\n\n` +
    `De factuur zit als PDF in het zojuist gedownloade bestand — voeg die toe als bijlage.\n\n` +
    `Met vriendelijke groet,\nWIRE Solutions`;
  return `mailto:${pv.email.trim()}?subject=${encodeURIComponent(onderwerp)}&body=${encodeURIComponent(tekst)}`;
}

export function pvHerinneringMail(f: Factuur): string {
  const pv = f.pv!;
  const t = factuurTotalen(f);
  const n = (pv.herinneringen?.length ?? 0) + 1;
  const onderwerp = `${n > 1 ? `${n}e herinnering` : "Herinnering"}: goedkeuring PV-staat — ${kop(f)}`;
  const tekst =
    `Beste ${pv.projectleider || "projectleider"},\n\n` +
    `Op ${datumNL(pv.verstuurdOp)} hebben wij u de PV-staat gestuurd bij ${kop(f)} (${euro(t.subtotaal)} excl. btw). ` +
    `Wij hebben hiervoor nog geen goedkeuringscode ontvangen (${dagenTussen(pv.verstuurdOp, vandaagISO())} dagen open).\n\n` +
    `Zonder de code kunnen wij de factuur niet indienen bij de financiële administratie. Wilt u de goedkeuring binnen Stedin afronden en ons de code toesturen?\n\n` +
    `Alvast bedankt.\n\nMet vriendelijke groet,\nWIRE Solutions`;
  return `mailto:${pv.email.trim()}?subject=${encodeURIComponent(onderwerp)}&body=${encodeURIComponent(tekst)}`;
}
