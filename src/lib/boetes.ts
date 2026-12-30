// Boetes (29-12-2026): twee categorieën.
//   • Werk (via loon) — gemeentelijke boetes zoals parkeerboetes; ingehouden op het loon. Open → Ingehouden.
//   • Persoonlijk (zelf betalen) — CJIB-boetes zoals snelheid; de medewerker betaalt zelf. Open → Betaald.
// Termijnen ("Via loon") en "Kwijtgescholden" blijven bestaan. Oude boetes (zonder categorie) houden
// hun oude statussen en worden niet omgezet.
import type { Boete, BoeteCategorie, BoeteStatus } from "./types";
import { vandaagISO, plusDagen } from "./pvStaten";

export const CATEGORIE_LABEL: Record<BoeteCategorie, string> = { werk: "Werk (via loon)", persoonlijk: "Persoonlijk (zelf betalen)" };
export const CATEGORIE_UITLEG: Record<BoeteCategorie, string> = {
  werk: "Gemeentelijke boete, bv. parkeren. Wordt ingehouden op het loon.",
  persoonlijk: "CJIB-boete, bv. snelheid. De medewerker betaalt deze zelf.",
};
export const STATUSSEN_VOOR: Record<BoeteCategorie | "oud", BoeteStatus[]> = {
  werk: ["Open", "Via loon", "Ingehouden", "Kwijtgescholden"],
  persoonlijk: ["Open", "Betaald", "Kwijtgescholden"],
  oud: ["Open", "Via loon", "Betaald", "Kwijtgescholden"],
};
export const statussenVan = (b: Pick<Boete, "categorie">) => STATUSSEN_VOOR[b.categorie ?? "oud"];
export const isAfgehandeld = (b: Boete) => b.status === "Betaald" || b.status === "Ingehouden" || b.status === "Kwijtgescholden";

// Persoonlijke boete over de uiterste betaaldatum en nog niet afgevinkt → rood + melding aan Leiding.
export const isVerlopen = (b: Boete, vandaag = vandaagISO()) =>
  b.categorie === "persoonlijk" && !isAfgehandeld(b) && !!b.uitersteBetaaldatum && b.uitersteBetaaldatum < vandaag;
export const dagenTotUiterste = (b: Boete, vandaag = vandaagISO()) =>
  b.uitersteBetaaldatum ? Math.round((new Date(b.uitersteBetaaldatum + "T12:00:00").getTime() - new Date(vandaag + "T12:00:00").getTime()) / 864e5) : null;

export const BOETE_HERINNER_DAGEN = 14;
export const BOETE_LAATSTE_VOORAF = 3;
// Wanneer gaat de volgende herinnering? Elke 2 weken vanaf de boetedatum (of de laatste herinnering),
// plus een laatste 3 dagen vóór de uiterste betaaldatum. Daarna niet meer.
export function volgendeBoeteHerinnering(b: Boete, vandaag = vandaagISO()): string | null {
  if (b.categorie !== "persoonlijk" || isAfgehandeld(b)) return null;
  if (b.uitersteBetaaldatum && b.uitersteBetaaldatum < vandaag) return null; // verlopen: geen herinneringen meer (Leiding krijgt een melding)
  const laatste = [...(b.herinneringen ?? [])].sort().pop() ?? b.datum;
  const kandidaten = [plusDagen(laatste, BOETE_HERINNER_DAGEN)];
  if (b.uitersteBetaaldatum) {
    const laatsteVooraf = plusDagen(b.uitersteBetaaldatum, -BOETE_LAATSTE_VOORAF);
    if (!(b.herinneringen ?? []).some((h) => h >= laatsteVooraf)) kandidaten.push(laatsteVooraf);
    const vooruit = kandidaten.filter((d) => d <= b.uitersteBetaaldatum!).sort();
    const eerst = vooruit.find((d) => d >= vandaag) ?? (vooruit.length ? vandaag : null); // achterstallig → gaat bij de volgende ronde
    return eerst;
  }
  return kandidaten[0] < vandaag ? vandaag : kandidaten[0];
}

// Het herinneringsmoment waar we nu in zitten (30-12-2026): elke 14 dagen na de boetedatum, plus 3 dagen
// vóór de uiterste betaaldatum. Geeft de datum van het laatst gepasseerde moment, of null als er nog
// geen herinnering nodig is. Gebruikt voor de melding in de app (die blijft tot het volgende moment weg
// als je hem wegklikt).
export function huidigBoeteMoment(b: Boete, vandaag = vandaagISO()): string | null {
  if (b.categorie !== "persoonlijk" || isAfgehandeld(b)) return null;
  const momenten: string[] = [];
  for (let d = plusDagen(b.datum, BOETE_HERINNER_DAGEN); d <= vandaag; d = plusDagen(d, BOETE_HERINNER_DAGEN)) momenten.push(d);
  if (b.uitersteBetaaldatum) {
    const vooraf = plusDagen(b.uitersteBetaaldatum, -BOETE_LAATSTE_VOORAF);
    if (vooraf <= vandaag) momenten.push(vooraf);
    if (b.uitersteBetaaldatum < vandaag) momenten.push(b.uitersteBetaaldatum);
  }
  return momenten.sort().pop() ?? null;
}

// Mail aan de medewerker over zijn boete: bij een nieuwe boete de melding, daarna een herinnering.
export type BoeteMailSoort = "nieuw" | "herinnering";
export function boeteMailSoort(b: Boete, vandaag = vandaagISO()): BoeteMailSoort {
  return !(b.herinneringen ?? []).length && plusDagen(b.datum, BOETE_HERINNER_DAGEN) > vandaag ? "nieuw" : "herinnering";
}
export function maakBoeteMail(b: Boete, naam: string, email: string, soort: BoeteMailSoort): { aan: string; onderwerp: string; tekst: string } {
  const bedrag = b.bedrag.toLocaleString("nl-NL", { style: "currency", currency: "EUR" });
  const datum = (iso?: string) => (iso ? iso.split("-").reverse().join("-") : "");
  const voornaam = naam.split(" ")[0] || naam;
  const wat = b.categorie === "persoonlijk"
    ? `Deze boete betaal je zelf${b.uitersteBetaaldatum ? `, uiterlijk op ${datum(b.uitersteBetaaldatum)} (daarna volgt een verhoging van het CJIB)` : ""}. Heb je betaald? Vink het dan af in het dashboard onder "Boetes" → "Ik heb betaald".`
    : b.categorie === "werk" ? "Deze boete wordt via je loon ingehouden." : "Je vindt de details in het dashboard onder \"Boetes\".";
  if (soort === "nieuw") return {
    aan: email,
    onderwerp: `Nieuwe boete: ${b.omschrijving} (${bedrag})`,
    tekst: `Hoi ${voornaam},\n\nEr is een boete op jouw naam binnengekomen: ${b.omschrijving}, ${bedrag} (datum ${datum(b.datum)}).\n\n${wat}${b.bestand ? "\n\nDe boete zelf zit in de bijlage en staat ook in het dashboard onder \"Boetes\"." : ""}\n\nMet vriendelijke groet,\nWIRE Solutions`,
  };
  return {
    aan: email,
    onderwerp: `Herinnering: boete ${b.omschrijving} (${bedrag}) nog betalen`,
    tekst: `Hoi ${voornaam},\n\nVolgens ons dashboard staat de boete ${b.omschrijving} (${bedrag}) nog open.\n\n${wat}\n\nMet vriendelijke groet,\nWIRE Solutions`,
  };
}
