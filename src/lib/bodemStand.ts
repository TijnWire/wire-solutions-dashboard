// Bodemonderzoeken: de adreslijst van een plaats met per huis de stand. "Afgesproken" volgt uit de
// planning: er staat een (niet geannuleerde) afspraak op dat adres.
import type { GasAdres, Schouwafspraak } from "./types";
import { normPlaats } from "./schouw";

// Adres vergelijken tussen de adreslijst en de afspraken: straat + huisnummer (met toevoeging), zonder spaties/hoofdletters.
export const adresSleutel = (straat: string, nr: string) => `${straat.toLowerCase().replace(/\s+/g, " ").trim()}|${nr.toLowerCase().replace(/[\s-]+/g, "")}`;

export function bodemAdressen(sleutel: string, gasAdressen: GasAdres[], afspraken: Schouwafspraak[]): GasAdres[] {
  if (!sleutel) return [];
  const opAdres = new Map<string, Schouwafspraak>();
  for (const a of afspraken) if (a.status !== "Geannuleerd") opAdres.set(adresSleutel(a.straat, a.huisnummer), a);
  return gasAdressen.filter((x) => x.projectId === `bodem:${sleutel}`).map((x): GasAdres => {
    const af = opAdres.get(adresSleutel(x.straat, `${x.huisnummer}${x.toevoeging}`));
    return af ? { ...x, status: "afgesproken", datum: af.datum && /^\d{4}-\d{2}-\d{2}$/.test(af.datum) ? af.datum : undefined, telefoon: af.telefoon || x.telefoon } : x;
  });
}

export type BodemCijfers = { adressen: number; brieven: number; afgesproken: number; vrij: number; weigert: number; alleenBrief: number };
export function bodemCijfers(lijst: GasAdres[]): BodemCijfers {
  return {
    adressen: lijst.length,
    brieven: lijst.filter((x) => x.briefOp).length,
    // "Vrij in te plannen" telt als afgesproken: daar hoeft niemand meer langs.
    afgesproken: lijst.filter((x) => x.status === "afgesproken" || x.status === "vrij").length,
    vrij: lijst.filter((x) => x.status === "vrij").length,
    weigert: lijst.filter((x) => x.status === "weigert").length,
    alleenBrief: lijst.filter((x) => x.briefOp && x.status !== "afgesproken" && x.status !== "vrij" && x.status !== "weigert").length,
  };
}

// De stand over alle plaatsen samen, zoals de kop van Mijn werk hem toont (leiding). Eén functie, zodat
// elke plek die deze cijfers laat zien (ook de demo-controle) precies hetzelfde telt.
export function bodemStandTotaal(gasAdressen: GasAdres[], schouwafspraken: Schouwafspraak[], vandaag: string) {
  const plaatsen = [...new Set(gasAdressen.filter((a) => a.projectId.startsWith("bodem:")).map((a) => a.projectId.slice(6)))];
  let open = 0, gepland = 0, gedaan = 0, weigert = 0;
  for (const pl of plaatsen) {
    for (const a of bodemAdressen(pl, gasAdressen, schouwafspraken.filter((x) => x.soort === "bodem" && !x.gearchiveerd && normPlaats(x.plaats) === pl))) {
      if (a.status === "weigert") { weigert++; continue; }
      if (a.status === "vrij") { gepland++; continue; }
      if (a.status !== "afgesproken") open++;
      else if (a.datum && a.datum < vandaag) gedaan++;
      else gepland++;
    }
  }
  return { plaatsen, open, gepland, gedaan, weigert };
}
