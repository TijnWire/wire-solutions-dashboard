// PD-nummers altijd aan elkaar tonen: "PD 36131532" → "PD36131532" (15-12-2026).
export const pdTekst = (pd?: string | null): string => (pd ?? "").replace(/\s+/g, "").toUpperCase();

// Ordernummer (22-12-2026): sommige opdrachten hebben geen PD-nummer maar een ordernummer van precies
// 8 cijfers, zonder "PD" ervoor. Dan heet het overal (ook op de factuur) "Ordernummer".
export const isOrdernummer = (pd?: string | null): boolean => /^\d{8}$/.test(pdTekst(pd));
export const pdLabel = (pd?: string | null): string => (isOrdernummer(pd) ? "Ordernummer" : "PD-nummer");
/** Op de factuur: een ordernummer krijgt het woord "Ordernummer" ervoor, een PD-nummer blijft zoals het is. */
export const pdOpFactuur = (pd?: string | null): string => (isOrdernummer(pd) ? `Ordernummer ${pdTekst(pd)}` : pdTekst(pd));
