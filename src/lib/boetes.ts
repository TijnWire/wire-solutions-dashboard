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
