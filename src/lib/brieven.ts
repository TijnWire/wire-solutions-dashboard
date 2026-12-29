import type { Adres } from "./types";

let teller = Date.now();
const nieuwId = () => `a-${++teller}`;

// Sorteer op huisnummer, daarna op toevoeging.
function vergelijk(a: Adres, b: Adres): number {
  if (a.huisnummer !== b.huisnummer) return a.huisnummer - b.huisnummer;
  return a.toevoeging.localeCompare(b.toevoeging, "nl", { numeric: true });
}

// Beste looproute: klassieke postbode-route — oneven kant omhoog, even kant omlaag.
// Zo loop je één keer de straat op aan de ene kant en terug aan de andere kant.
export function looproute(adressen: Adres[]): Adres[] {
  const teLopen = adressen.filter((a) => !a.ontbreekt);
  const oneven = teLopen.filter((a) => a.huisnummer % 2 === 1).sort(vergelijk);
  const even = teLopen.filter((a) => a.huisnummer % 2 === 0).sort((a, b) => vergelijk(b, a));
  return [...oneven, ...even];
}

// Detecteert ontbrekende huisnummers: gaten in de nummering, per even/oneven kant.
// Reeds als 'ontbreekt' gemelde nummers tellen als bekend, zodat ze niet opnieuw als gat verschijnen.
export function ontbrekendeNummers(adressen: Adres[]): number[] {
  const bekend = new Set(adressen.map((a) => a.huisnummer)); // incl. gemelde (ontbreekt)
  const echt = adressen.filter((a) => !a.ontbreekt).map((a) => a.huisnummer);
  const gaten: number[] = [];

  for (const pariteit of [1, 0]) {
    const kant = echt.filter((n) => n % 2 === pariteit).sort((a, b) => a - b);
    if (kant.length < 2) continue;
    const min = kant[0];
    const max = kant[kant.length - 1];
    for (let n = min + 2; n < max; n += 2) {
      if (!bekend.has(n)) gaten.push(n);
    }
  }
  return gaten.sort((a, b) => a - b);
}

// Maakt adressen aan voor een reeks huisnummers (van–tot, gefilterd op kant).
export function maakReeks(
  van: number,
  tot: number,
  kant: "alle" | "oneven" | "even"
): Adres[] {
  const adressen: Adres[] = [];
  const lo = Math.min(van, tot);
  const hi = Math.max(van, tot);
  for (let n = lo; n <= hi; n++) {
    if (kant === "oneven" && n % 2 !== 1) continue;
    if (kant === "even" && n % 2 !== 0) continue;
    adressen.push({
      id: nieuwId(),
      huisnummer: n,
      toevoeging: "",
      type: "woning",
      status: "Te doen",
      ontbreekt: false,
      notitie: "",
    });
  }
  return adressen;
}

// ── Adres-opmaak ──
// Nette Nederlandse plaatsnaam: "OUDERKERK AAN DEN IJSSEL" → "Ouderkerk aan den IJssel"
// (tussenvoegsels klein, IJ-digraaf hoofdletter). Idempotent.
const TUSSENVOEGSELS = new Set(["aan", "de", "den", "der", "des", "het", "in", "op", "te", "ten", "ter", "tot", "van", "bij", "over", "'t", "'s"]);
export function netjesPlaats(plaats: string): string {
  const woorden = plaats.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return woorden
    .map((w, i) => {
      if (i > 0 && TUSSENVOEGSELS.has(w)) return w;
      if (w.startsWith("ij")) return "IJ" + w.slice(2); // IJssel, IJmuiden
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");
}

// ── Google Maps ──
// Huisletters (A, B, …) blijven staan (Google vindt "Kerkweg 131 A"), maar locatie-markers die Maps
// NIET kan vinden ("TO"/tegenover, "BIJ", "NABIJ") halen we weg — anders faalt die stop.
function mapsToevoeging(toev: string): string {
  return toev
    .split(/\s+/)
    .filter((w) => w && !/^(t\.?o\.?|t\/o|tegenover|bij|nabij|nabi|naast)$/i.test(w))
    .join(" ")
    .trim();
}

// Elke route (ook deel 2, 3, …) start bij je eigen locatie (29-12-2026). Zonder origin pakte Google bij
// latere delen soms het eerste adres of de vorige route als begin; "My Location" is de vaste waarde die
// Google Maps herkent als "Mijn locatie".
const MIJN_LOCATIE = "My Location";

// Adres-tekst voor Google Maps: "Heemraadsweg 4, 2935 AW Ouderkerk aan den IJssel" (markers gestript).
function adresTekst(straat: string, postcode: string, plaats: string, a: Adres): string {
  const toev = mapsToevoeging(a.toevoeging);
  const nr = `${a.huisnummer}${toev ? " " + toev : ""}`;
  return `${straat} ${nr}, ${postcode} ${netjesPlaats(plaats)}`.replace(/\s+/g, " ").replace(/\s+,/g, ",").trim();
}

// Bouwt een Google Maps wandelroute met de adressen in volgorde.
// Google Maps ondersteunt max. ~10 stops per route, dus langere routes worden afgekapt.
export function googleMapsRouteUrl(
  straat: string,
  postcode: string,
  plaats: string,
  adressen: Adres[],
  maxStops = 10
): { url: string; afgekapt: boolean; aantal: number } {
  const stops = adressen.map((a) => adresTekst(straat, postcode, plaats, a));
  const afgekapt = stops.length > maxStops;
  const gebruikt = stops.slice(0, maxStops);
  const params = new URLSearchParams();
  params.set("api", "1");
  params.set("travelmode", "walking");
  params.set("origin", MIJN_LOCATIE);
  params.set("destination", gebruikt[gebruikt.length - 1] ?? `${straat}, ${plaats}`);
  const waypoints = gebruikt.slice(0, -1);
  if (waypoints.length) params.set("waypoints", waypoints.join("|"));
  return {
    url: `https://www.google.com/maps/dir/?${params.toString()}`,
    afgekapt,
    aantal: gebruikt.length,
  };
}

// Splits een lange looproute in delen van max. `maxStops` adressen — elk een losse Google Maps-route,
// zodat je bij veel adressen (bijv. 400) gewoon deel voor deel kunt lopen.
export function googleMapsRouteDelen(
  straat: string,
  postcode: string,
  plaats: string,
  adressen: Adres[],
  maxStops = 10
): { url: string; aantal: number; van: number; tot: number }[] {
  const delen: { url: string; aantal: number; van: number; tot: number }[] = [];
  for (let i = 0; i < adressen.length; i += maxStops) {
    const groep = adressen.slice(i, i + maxStops);
    const { url, aantal } = googleMapsRouteUrl(straat, postcode, plaats, groep, maxStops);
    delen.push({ url, aantal, van: i + 1, tot: i + groep.length });
  }
  return delen;
}

// Volledige adres-tekst (publiek) — voor een route over meerdere straten (hele import-map).
export function adresVolledig(straat: string, postcode: string, plaats: string, a: Adres): string {
  return adresTekst(straat, postcode, plaats, a);
}

// Bouwt Google Maps wandelroutes uit volledige adres-teksten (meerdere straten mogelijk), in delen
// van max. `maxStops`. Voor een hele map: alle adressen in looproute-volgorde, deel voor deel.
export function googleMapsRouteVanTeksten(stops: string[], maxStops = 10): { url: string; van: number; tot: number }[] {
  const delen: { url: string; van: number; tot: number }[] = [];
  for (let i = 0; i < stops.length; i += maxStops) {
    const groep = stops.slice(i, i + maxStops);
    if (groep.length === 0) continue;
    const params = new URLSearchParams();
    params.set("api", "1");
    params.set("travelmode", "walking");
  params.set("origin", MIJN_LOCATIE);
    params.set("destination", groep[groep.length - 1]);
    const waypoints = groep.slice(0, -1);
    if (waypoints.length) params.set("waypoints", waypoints.join("|"));
    delen.push({ url: `https://www.google.com/maps/dir/?${params.toString()}`, van: i + 1, tot: i + groep.length });
  }
  return delen;
}

// Navigatie naar één adres.
export function googleMapsAdresUrl(
  straat: string,
  postcode: string,
  plaats: string,
  a: Adres
): string {
  const params = new URLSearchParams();
  params.set("api", "1");
  params.set("travelmode", "walking");
  params.set("origin", MIJN_LOCATIE);
  params.set("destination", adresTekst(straat, postcode, plaats, a));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function nieuwAdres(huisnummer: number, toevoeging = ""): Adres {
  return {
    id: nieuwId(),
    huisnummer,
    toevoeging,
    type: "woning",
    status: "Te doen",
    ontbreekt: false,
    notitie: "",
  };
}

// ── Route altijd vanuit de richting Rotterdam (22-12-2026) ──
// De medewerkers vertrekken uit Rotterdam. Google Maps begint de route bij "Mijn locatie" (we geven
// bewust geen vertrekpunt mee) en de straten staan zo dat de eerste straat het dichtst bij Rotterdam
// ligt; daarna steeds de dichtstbijzijnde volgende straat. Coördinaten per straat komen van PDOK
// (de overheid) en worden op dit toestel onthouden.
const ROTTERDAM = { lat: 51.9225, lon: 4.47917 };
const COORD_CACHE = "wire.straatCoord";
type Punt = { lat: number; lon: number };
const afstand = (a: Punt, b: Punt) => {
  const k = Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
  return Math.hypot(a.lat - b.lat, (a.lon - b.lon) * k);
};
async function straatPunt(straat: string, plaats: string): Promise<Punt | null> {
  const sleutel = `${straat}|${plaats}`.toLowerCase();
  let cache: Record<string, Punt | null> = {};
  try { cache = JSON.parse(localStorage.getItem(COORD_CACHE) ?? "{}"); } catch { /* */ }
  if (sleutel in cache) return cache[sleutel];
  let punt: Punt | null = null;
  try {
    const q = encodeURIComponent(`${straat} ${plaats}`.trim());
    const r = await fetch(`https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?q=${q}&fq=type:(weg OR adres)&rows=1&fl=centroide_ll`);
    const d = (await r.json()) as { response?: { docs?: { centroide_ll?: string }[] } };
    const m = /POINT\(([\d.]+) ([\d.]+)\)/.exec(d.response?.docs?.[0]?.centroide_ll ?? "");
    if (m) punt = { lon: Number(m[1]), lat: Number(m[2]) };
  } catch { return null; } // geen verbinding: niet onthouden, later opnieuw proberen
  try { cache[sleutel] = punt; localStorage.setItem(COORD_CACHE, JSON.stringify(cache)); } catch { /* */ }
  return punt;
}
/** Zet de straten op volgorde vanuit Rotterdam: dichtstbijzijnde eerst, daarna steeds de volgende dichtstbijzijnde. */
export async function stratenVanafRotterdam<T extends { straat: string; plaats: string }>(straten: T[]): Promise<T[]> {
  const punten = await Promise.all(straten.map((s) => straatPunt(s.straat, s.plaats)));
  const met = straten.map((s, i) => ({ s, p: punten[i] })).filter((x): x is { s: T; p: Punt } => !!x.p);
  const zonder = straten.filter((_, i) => !punten[i]);
  const uit: T[] = [];
  let hier: Punt = ROTTERDAM;
  while (met.length) {
    let best = 0;
    for (let i = 1; i < met.length; i++) if (afstand(hier, met[i].p) < afstand(hier, met[best].p)) best = i;
    const [x] = met.splice(best, 1);
    uit.push(x.s); hier = x.p;
  }
  return [...uit, ...zonder];
}
