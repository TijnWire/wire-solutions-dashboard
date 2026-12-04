// Instagram-studio: posts in de WIRE-huisstijl, gevuld met échte cijfers uit het dashboard.
// ─────────────────────────────────────────────────────────────────────────────
// Privacy: op een post komen alléén getallen en plaatsnamen — nooit adressen, namen van bewoners,
// telefoonnummers of namen van medewerkers. Alles wordt in de browser getekend (canvas) en als PNG
// gedownload; er gaat niets naar Instagram of een andere dienst.

import type { Brievenronde, GasAdres, GasProject, Sanering, Schouwafspraak } from "./types";
import { isISODatum, weekNummer } from "./week";

export const MERK = { oranje: "#e08a33", bruin: "#4f2a08", diep: "#1f1205", creme: "#fff4e6", zand: "#f6e6d2" } as const;

export type Formaat = "feed" | "vierkant" | "story";
export const FORMATEN: Record<Formaat, { w: number; h: number; label: string }> = {
  feed: { w: 1080, h: 1350, label: "Feed 4:5" },
  vierkant: { w: 1080, h: 1080, label: "Vierkant 1:1" },
  story: { w: 1080, h: 1920, label: "Story 9:16" },
};
export type Thema = "donker" | "licht" | "oranje" | "bruin";
export const THEMAS: { key: Thema; label: string; kleur: string }[] = [
  { key: "donker", label: "Donker", kleur: "#1f1205" },
  { key: "bruin", label: "Bruin", kleur: "#4f2a08" },
  { key: "oranje", label: "Oranje", kleur: "#e08a33" },
  { key: "licht", label: "Crème", kleur: "#fff4e6" },
];
// Afwisselend thema per post, zodat het Instagram-raster niet overal hetzelfde is.
const PATROON: Thema[] = ["donker", "oranje", "licht", "bruin", "licht", "donker", "bruin", "oranje", "donker"];
export const autoThema = (index: number): Thema => PATROON[index % PATROON.length];

type Palet = { bg: [string, string]; verticaal?: boolean; tekst: string; zacht: string; kaart: string; rand: string; accent: string; opAccent: string; merk: string; merkAlpha: number; woordmerk: "licht" | "donker" | "opOranje"; gloed: string };
const PALET: Record<Thema, Palet> = {
  donker: { bg: ["#2a1606", "#1f1205"], tekst: "#fff4e6", zacht: "rgba(255,244,230,.68)", kaart: "rgba(255,244,230,.06)", rand: "rgba(255,244,230,.14)", accent: "#e08a33", opAccent: "#1f1205", merk: "#e08a33", merkAlpha: 0.1, woordmerk: "licht", gloed: "rgba(224,138,51,.28)" },
  bruin: { bg: ["#5c3412", "#3a1e06"], tekst: "#fff4e6", zacht: "rgba(255,244,230,.74)", kaart: "rgba(255,244,230,.08)", rand: "rgba(255,244,230,.18)", accent: "#f0a04b", opAccent: "#2a1606", merk: "#f0a04b", merkAlpha: 0.13, woordmerk: "licht", gloed: "rgba(240,160,75,.3)" },
  oranje: { bg: ["#eb9a4c", "#d9782a"], tekst: "#1f1205", zacht: "rgba(31,18,5,.74)", kaart: "rgba(255,244,230,.2)", rand: "rgba(31,18,5,.18)", accent: "#1f1205", opAccent: "#fff4e6", merk: "#fff4e6", merkAlpha: 0.22, woordmerk: "opOranje", gloed: "rgba(255,244,230,.35)" },
  licht: { bg: ["#fff4e6", "#f6e6d2"], verticaal: true, tekst: "#4f2a08", zacht: "rgba(79,42,8,.68)", kaart: "rgba(79,42,8,.05)", rand: "rgba(79,42,8,.12)", accent: "#e08a33", opAccent: "#1f1205", merk: "#e08a33", merkAlpha: 0.12, woordmerk: "donker", gloed: "rgba(224,138,51,.22)" },
};
export type Sjabloon = "werk" | "cover" | "week" | "project" | "mijlpaal" | "vacature";

// ── Wat wij doen: de werkzaamheden als content (los van de cijfers) ──────────
export type Werk = { key: string; titel: string; tekst: string; stappen: string[]; icoon: string; tags: string };
export const WERKZAAMHEDEN: Werk[] = [
  { key: "brieven", icoon: "brieven", titel: "Brieven bezorgen",
    tekst: "Voordat er in een wijk gewerkt wordt, weten bewoners het van ons. Wij bezorgen de aankondigingsbrieven huis voor huis.",
    stappen: ["Per straat een vaste looproute", "Elke brief wordt afgevinkt", "Straat klaar? Direct teruggemeld"], tags: "#brievenbezorgen #bezorger #wijkwerk" },
  { key: "schouw", icoon: "schouw", titel: "Schouwafspraken",
    tekst: "Wij plannen de afspraken met bewoners, zodat de monteur de situatie in huis kan bekijken voordat het werk begint.",
    stappen: ["Bewoners bellen of aan de deur", "Vast tijdvak dat de bewoner past", "Weekplanning klaar voor de monteurs"], tags: "#schouw #afspraakmaker #planning" },
  { key: "bodem", icoon: "bodem", titel: "Bodemonderzoek",
    tekst: "Voor er gegraven wordt, moet de bodem onderzocht worden. Wij informeren de buurt en maken de afspraken voor het onderzoek.",
    stappen: ["Brieven in de hele straat", "Afspraak per adres, met contactgegevens", "Opmerkingen direct gedeeld met het team"], tags: "#bodemonderzoek #grondwerk #infra" },
  { key: "gas", icoon: "gas", titel: "Vervangen gasleidingen",
    tekst: "Oude gasleidingen maken plaats voor nieuwe. Wij zorgen dat elke bewoner weet wanneer de ploeg langskomt.",
    stappen: ["Brief bij elk huis", "Afspraak in een blok: 08–12 of 12–16", "Ploegen werken huis voor huis volgens plan"], tags: "#gasleidingen #veiligheid #netbeheer" },
  { key: "saneren", icoon: "saneren", titel: "Saneren",
    tekst: "Bij het saneren van aansluitingen gaan we portiek voor portiek. Iedere voordeur, iedere bewoner krijgt persoonlijke aandacht.",
    stappen: ["Aan de deur: datum en telefoonnummer", "Dag vooraf bellen en een SMS", "Na afloop de checklist ingescand"], tags: "#saneren #portiek #bewonerscontact" },
  { key: "voorschouw", icoon: "voorschouw", titel: "Voorschouwen",
    tekst: "Wij brengen vooraf in kaart hoe de situatie in de wijk is, zodat het werk daarna soepel en veilig verloopt.",
    stappen: ["Wijk lopen met een vaste lijst", "Situatie per adres vastgelegd", "Klaar voor de uitvoering"], tags: "#voorschouw #inspectie #voorbereiding" },
];

// ── Contentbibliotheek: alle posts, per groep ──────────────────────────────
export type ContentGroep = "Wat wij doen" | "Voor bewoners" | "Werken bij WIRE" | "Achter de schermen";
export const GROEPEN: ContentGroep[] = ["Wat wij doen", "Voor bewoners", "Werken bij WIRE", "Achter de schermen"];
export type ContentItem = {
  key: string; groep: ContentGroep; sjabloon: "werk" | "cover" | "vacature"; kicker: string; titel: string; tekst: string;
  stappen?: string[]; punten?: string[]; kop?: string; icoon: string; tags: string; oproep?: string; controleer?: string;
};
const DM = "Meer weten? Stuur een DM";
export const CONTENT: ContentItem[] = [
  // Wat wij doen
  { key: "cover", groep: "Wat wij doen", sjabloon: "cover", icoon: "cover", kicker: "Wat wij doen", titel: "Elke dag in de wijk voor de energietransitie",
    tekst: "Van de eerste brief tot de afspraak aan de deur: dit is ons werk in het veld.", kop: "Dit doen wij",
    stappen: ["Bewoners informeren", "Afspraken plannen", "De wijk voorbereiden op het werk"], tags: "#watwijdoen", oproep: DM },
  ...WERKZAAMHEDEN.map((w, i): ContentItem => ({ key: w.key, groep: "Wat wij doen", sjabloon: "werk", icoon: w.icoon, kicker: `Wat wij doen · ${String(i + 1).padStart(2, "0")}`,
    titel: w.titel, tekst: w.tekst, stappen: w.stappen, kop: "Zo gaat het", tags: w.tags, oproep: DM })),
  // Voor bewoners
  { key: "brief-gekregen", groep: "Voor bewoners", sjabloon: "werk", icoon: "brieven", kicker: "Voor bewoners", titel: "Brief van ons gekregen?",
    tekst: "Dan wordt er binnenkort in jouw straat gewerkt aan het energienet.", kop: "Zo werkt het",
    stappen: ["In de brief staat wat er gaat gebeuren", "Maak een afspraak via het nummer in de brief", "Op het afgesproken moment staan we voor de deur"], tags: "#bewoners #informatie #inmijnstraat", oproep: "Vragen? Bel het nummer op de brief" },
  { key: "verzetten", groep: "Voor bewoners", sjabloon: "werk", icoon: "verzetten", kicker: "Voor bewoners", titel: "Past het tijdstip niet?",
    tekst: "Geen probleem. Laat het ons zo snel mogelijk weten, dan zoeken we samen een ander moment.", kop: "Zo regel je het",
    stappen: ["Bel het nummer dat in de brief staat", "Kies samen een nieuw moment", "Wij zetten de afspraak direct om"], tags: "#bewoners #afspraak #service", oproep: "Bel het nummer op de brief" },
  { key: "herkennen", groep: "Voor bewoners", sjabloon: "werk", icoon: "herkennen", kicker: "Voor bewoners", titel: "Zo herken je ons",
    tekst: "Staan we bij je aan de deur? Zo weet je zeker dat wij het zijn.", kop: "Let op",
    stappen: ["Je hebt vooraf een brief van ons gehad", "Vraag gerust om legitimatie", "Twijfel? Bel het nummer op de brief"], tags: "#veiligheid #bewoners #aandedeur", oproep: DM,
    controleer: "Klopt het dat jullie medewerkers zich kunnen legitimeren?" },
  { key: "waarom", groep: "Voor bewoners", sjabloon: "werk", icoon: "waarom", kicker: "Voor bewoners", titel: "Waarom dit werk in jouw straat?",
    tekst: "Het energienet wordt vernieuwd, zodat iedereen ook in de toekomst betrouwbaar energie heeft.", kop: "Wat er gebeurt",
    stappen: ["Oude leidingen worden vervangen", "Het net wordt klaargemaakt voor de toekomst", "Bewoners worden vooraf goed geïnformeerd"], tags: "#energietransitie #netwerk #toekomst", oproep: DM },
  // Werken bij WIRE
  { key: "dag-afspraakmaker", groep: "Werken bij WIRE", sjabloon: "werk", icoon: "schouw", kicker: "Werken bij WIRE", titel: "Een dag als afspraakmaker",
    tekst: "Contact met bewoners, een strakke planning en elke dag resultaat zien.", kop: "Zo ziet je dag eruit",
    stappen: ["09:00|Je planning voor vandaag", "09:30|Bewoners bellen en langs de deur", "12:00|Lunchpauze", "13:00|Afspraken inplannen", "15:30|Planning afronden"], tags: "#werkenbij #afspraakmaker #vacature", oproep: "Interesse? Stuur een DM",
    controleer: "De tijden zijn een voorbeeld; pas ze aan als jullie dag anders loopt." },
  { key: "dag-bezorger", groep: "Werken bij WIRE", sjabloon: "werk", icoon: "brieven", kicker: "Werken bij WIRE", titel: "Een dag als bezorger",
    tekst: "Buiten werken, in je eigen tempo, met een vaste route door de wijk.", kop: "Zo ziet je dag eruit",
    stappen: ["09:00|Route en brieven klaar", "09:30|Straat voor straat bezorgen", "12:00|Pauze", "13:00|Verder met je route", "15:30|Straten klaarmelden in de app"], tags: "#werkenbij #bezorger #bijbaan", oproep: "Interesse? Stuur een DM",
    controleer: "De tijden zijn een voorbeeld; pas ze aan als jullie dag anders loopt." },
  { key: "bieden", groep: "Werken bij WIRE", sjabloon: "werk", icoon: "bieden", kicker: "Werken bij WIRE", titel: "Wat wij je bieden",
    tekst: "Bij WIRE werk je mee aan iets dat ertoe doet: het energienet van morgen.", kop: "Waarom WIRE",
    stappen: ["Werk in je eigen regio", "Flexibele uren", "Een team dat je op weg helpt"], tags: "#werkenbij #team #energietransitie", oproep: "Stuur ons een DM" },
  { key: "solliciteren", groep: "Werken bij WIRE", sjabloon: "werk", icoon: "solliciteren", kicker: "Werken bij WIRE", titel: "Zo word je collega",
    tekst: "Geen lange sollicitatieprocedure: gewoon kennismaken en aan de slag.", kop: "In drie stappen",
    stappen: ["Stuur ons een DM met je naam en regio", "We bellen je voor een kennismaking", "Je loopt eerst mee met een collega"], tags: "#solliciteren #werkenbij #vacature", oproep: "Stuur ons een DM",
    controleer: "Klopt deze sollicitatieprocedure?" },
  { key: "vacature", groep: "Werken bij WIRE", sjabloon: "vacature", icoon: "cover", kicker: "Wij zoeken jou", titel: "Afspraakmakers & bezorgers",
    tekst: "Help mee aan de energietransitie, gewoon in je eigen regio.", punten: ["Werken in je eigen regio", "Flexibele uren, ook naast je studie", "Direct aan de slag, wij leren je het vak"],
    tags: "", oproep: "Stuur ons een DM" },
  // Achter de schermen
  { key: "dashboard", groep: "Achter de schermen", sjabloon: "werk", icoon: "dashboard", kicker: "Achter de schermen", titel: "Ons eigen dashboard",
    tekst: "Alles wat we in het veld doen, komt direct samen in ons eigen dashboard.", kop: "Wat het oplevert",
    stappen: ["Planning en adressen altijd actueel", "Kantoor ziet direct wat klaar is", "Minder papier, minder fouten"], tags: "#achterdeschermen #digitaal #innovatie", oproep: DM },
  { key: "digitaal", groep: "Achter de schermen", sjabloon: "werk", icoon: "digitaal", kicker: "Achter de schermen", titel: "Van papier naar telefoon",
    tekst: "Waar vroeger lijsten op papier rondgingen, werkt ons team nu met de telefoon.", kop: "Zo werken we nu",
    stappen: ["De planning staat op je telefoon", "Per adres afvinken wat er gedaan is", "De planning voor de opdrachtgever in één klik"], tags: "#achterdeschermen #digitalisering #slimwerken", oproep: DM },
  { key: "uitspraak", groep: "Achter de schermen", sjabloon: "cover", icoon: "uitspraak", kicker: "Uit het team", titel: "“Zet hier een echte uitspraak van een collega.”",
    tekst: "— Naam, functie", tags: "#team #collega #werkenbij", oproep: DM,
    controleer: "Vul een echte uitspraak in, met toestemming van de collega." },
];

// ── Cijfers ──────────────────────────────────────────────────────────────────

// "Rotterdam (1) Rene" → "Rotterdam", "Den Haag Patrick" blijft niet hangen op de naam van een collega.
export function schonePlaats(naam: string, medewerkers: string[] = []): string {
  let s = (naam ?? "").replace(/\s*\(\d+\).*$/, "").trim();
  for (const m of medewerkers) if (m && s.toLowerCase().endsWith(" " + m.toLowerCase())) s = s.slice(0, -m.length - 1).trim();
  s = s.replace(/^bodem:/i, "");
  // Alleen als alles in kleine letters staat de eerste letter groot ("lexmond" → "Lexmond");
  // "Loenen aan de Vecht" blijft zoals het is.
  return s === s.toLowerCase() ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

const inWeek = (iso: string | undefined, maandag: string, zondag: string) => !!iso && isISODatum(iso.slice(0, 10)) && iso.slice(0, 10) >= maandag && iso.slice(0, 10) <= zondag;

export type WeekCijfers = { week: number; brieven: number; afspraken: number; schouw: number; plaatsen: string[] };

export function weekCijfers(p: { maandag: string; zondag: string; rondes: Brievenronde[]; gasAdressen: GasAdres[]; schouwafspraken: Schouwafspraak[]; saneringen: Sanering[]; voornamen: string[] }): WeekCijfers {
  const { maandag, zondag, voornamen } = p;
  const plaatsen = new Map<string, number>();
  const tel = (plaats: string) => { const s = schonePlaats(plaats, voornamen); if (s) plaatsen.set(s, (plaatsen.get(s) ?? 0) + 1); };
  let brieven = 0, afspraken = 0, schouw = 0;
  for (const r of p.rondes) for (const a of r.adressen) if (a.status === "Gegooid" && inWeek(a.gegooidOp, maandag, zondag)) { brieven++; tel(r.plaats); }
  for (const a of p.gasAdressen) {
    if (inWeek(a.briefOp, maandag, zondag)) { brieven++; tel(a.plaats); }
    if (a.status === "afgesproken" && inWeek(a.datum, maandag, zondag)) { afspraken++; tel(a.plaats); }
  }
  for (const a of p.schouwafspraken) if (a.soort !== "bodem" && inWeek(a.datum, maandag, zondag)) { schouw++; tel(a.plaats); }
  for (const s of p.saneringen) for (const a of s.adressen) if (a.bevestigd && inWeek(a.datum, maandag, zondag)) { afspraken++; tel(a.plaats || s.naam); }
  const lijst = [...plaatsen.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n);
  return { week: weekNummer(maandag), brieven, afspraken, schouw, plaatsen: lijst };
}

export type ProjectKeuze = { id: string; soort: string; plaats: string; adressen: number; brieven: number; afspraken: number };

export function projectKeuzes(p: { gasProjecten: GasProject[]; gasAdressen: GasAdres[]; voornamen: string[] }): ProjectKeuze[] {
  const uit: ProjectKeuze[] = [];
  const groepen = new Map<string, GasAdres[]>();
  for (const a of p.gasAdressen) groepen.set(a.projectId, [...(groepen.get(a.projectId) ?? []), a]);
  for (const [id, lijst] of groepen) {
    const gas = p.gasProjecten.find((g) => g.id === id);
    const bodem = id.startsWith("bodem:");
    if (!gas && !bodem) continue;
    uit.push({
      id, soort: bodem ? "Bodemonderzoek" : "Vervangen gasleidingen",
      plaats: schonePlaats(gas?.naam ?? lijst[0]?.plaats ?? id.slice(6), p.voornamen),
      adressen: lijst.length, brieven: lijst.filter((a) => a.briefOp).length, afspraken: lijst.filter((a) => a.status === "afgesproken").length,
    });
  }
  return uit.sort((a, b) => b.adressen - a.adressen);
}

export type Totalen = { brieven: number; afspraken: number; plaatsen: number };
export function totalen(p: { rondes: Brievenronde[]; gasAdressen: GasAdres[]; schouwafspraken: Schouwafspraak[]; saneringen: Sanering[]; voornamen: string[] }): Totalen {
  const plaatsen = new Set<string>();
  let brieven = 0, afspraken = 0;
  for (const r of p.rondes) for (const a of r.adressen) if (a.status === "Gegooid") { brieven++; plaatsen.add(schonePlaats(r.plaats, p.voornamen)); }
  for (const a of p.gasAdressen) { if (a.briefOp) brieven++; if (a.status === "afgesproken") afspraken++; plaatsen.add(schonePlaats(a.plaats, p.voornamen)); }
  for (const a of p.schouwafspraken) if (a.soort !== "bodem") { afspraken++; plaatsen.add(schonePlaats(a.plaats, p.voornamen)); }
  for (const s of p.saneringen) for (const a of s.adressen) if (a.bevestigd) afspraken++;
  plaatsen.delete("");
  return { brieven, afspraken, plaatsen: plaatsen.size };
}

// ── Tekenen ──────────────────────────────────────────────────────────────────

export type PostInhoud = {
  sjabloon: Sjabloon;
  kicker: string;
  titel: string;
  tekst: string;
  cijfers: { waarde: string; label: string }[];
  chips: string[];
  voortgang?: number; // 0–1, voor "project in beeld"
  voortgangLabel?: string;
  punten?: string[];  // vacature
  oproep?: string;    // vacature / afsluiter
  stappen?: string[]; // werkzaamheid: "zo gaat het"
  icoon?: HTMLImageElement;
  teller?: string;    // carrousel, bv. "2/7"
  kop?: string;       // kopje boven de stappen
};

const F = (gewicht: number, px: number) => `${gewicht} ${px}px Inter, "Segoe UI", system-ui, -apple-system, sans-serif`;

function regels(g: CanvasRenderingContext2D, tekst: string, breedte: number): string[] {
  const uit: string[] = [];
  for (const alinea of tekst.split("\n")) {
    let regel = "";
    for (const woord of alinea.split(" ")) {
      const probeer = regel ? `${regel} ${woord}` : woord;
      if (g.measureText(probeer).width > breedte && regel) { uit.push(regel); regel = woord; } else regel = probeer;
    }
    uit.push(regel);
  }
  return uit;
}
// Tekst met afbreken; geeft de y onder het blok terug. Krimpt de letter tot het in maxRegels past.
function blok(g: CanvasRenderingContext2D, tekst: string, x: number, y: number, breedte: number, gewicht: number, px: number, kleur: string, lh = 1.12, maxRegels = 99): number {
  let grootte = px, lijst: string[];
  // Kleiner tot het in maxRegels past én geen enkel woord breder is dan het vak (lange woorden als "Voorschouwen").
  do { g.font = F(gewicht, grootte); lijst = regels(g, tekst, breedte); grootte -= 4; } while ((lijst.length > maxRegels || lijst.some((r) => g.measureText(r).width > breedte)) && grootte > 24);
  grootte += 4;
  g.fillStyle = kleur; g.textBaseline = "alphabetic";
  lijst.forEach((r, i) => g.fillText(r, x, y + grootte + i * grootte * lh));
  return y + grootte + (lijst.length - 1) * grootte * lh + grootte * (lh - 1) + 6;
}

const rr = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); };

// Het beeldmerk (de "W" uit het logo) als lijntekening — groot en zacht op de achtergrond.
const MERK_PADEN: [number, number][][] = [
  [[337, 125], [501, 231], [510, 461], [415, 413]],
  [[877, 125], [712, 231], [703, 461], [798, 413]],
  [[415, 413], [607, 262], [798, 413]],
  [[510, 461], [607, 383], [703, 461]],
  [[607, 285], [607, 383]],
];
function beeldmerk(g: CanvasRenderingContext2D, cx: number, cy: number, breedte: number, kleur: string, lijn: number) {
  const s = breedte / 562;
  g.save(); g.translate(cx - (326 + 281) * s, cy - (114 + 178) * s); g.scale(s, s);
  g.strokeStyle = kleur; g.lineWidth = lijn / s; g.lineJoin = "round"; g.lineCap = "round";
  MERK_PADEN.forEach((pad, i) => { g.beginPath(); pad.forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y))); if (i < 2) g.closePath(); g.stroke(); });
  g.beginPath(); g.arc(607, 262, 23, 0, Math.PI * 2); g.stroke();
  g.restore();
}

export type Beelden = { woordmerkLicht?: HTMLImageElement; woordmerkDonker?: HTMLImageElement; woordmerkOpOranje?: HTMLImageElement };

export function tekenPost(doek: HTMLCanvasElement, inhoud: PostInhoud, formaat: Formaat, thema: Thema, beelden: Beelden) {
  const { w: W, h: H } = FORMATEN[formaat];
  doek.width = W; doek.height = H;
  const g = doek.getContext("2d")!;
  const P = PALET[thema] ?? PALET.donker;
  const { tekst, zacht, kaart, rand } = P;
  const A = P.accent, OA = P.opAccent;
  const M = 88; // marge
  const story = formaat === "story", vierkant = formaat === "vierkant";
  const kopY = story ? 170 : M;
  const voetY = H - (story ? 200 : M + 10);

  const achtergrondEnKop = () => {
    { const gr = P.verticaal ? g.createLinearGradient(0, 0, 0, H) : g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, P.bg[0]); gr.addColorStop(1, P.bg[1]); g.fillStyle = gr; }
    g.fillRect(0, 0, W, H);
    g.save(); g.globalAlpha = P.merkAlpha; beeldmerk(g, W * 0.78, H - W * 0.3, W * 1.05, P.merk, 14); g.restore();
    const wm = P.woordmerk === "licht" ? beelden.woordmerkLicht : P.woordmerk === "opOranje" ? beelden.woordmerkOpOranje ?? beelden.woordmerkDonker : beelden.woordmerkDonker;
    if (wm?.complete && wm.naturalWidth) { const bw = 380, bh = bw * (wm.naturalHeight / wm.naturalWidth); g.drawImage(wm, M, kopY, bw, bh); }
    else { g.font = F(900, 44); g.fillStyle = tekst; g.fillText("WIRE SOLUTIONS", M, kopY + 44); }
    if (inhoud.teller) { g.font = F(800, 30); g.fillStyle = tekst; g.textAlign = "right"; g.fillText(inhoud.teller, W - M, kopY + 42); g.textAlign = "left"; }
    else { g.fillStyle = A; rr(g, W - M - 120, kopY + 30, 120, 8, 4); g.fill(); }
  };

  // De inhoud vanaf y; geeft de onderkant terug.
  const lichaam = (y: number): number => {
    g.font = F(800, 30); g.fillStyle = A;
    g.fillText(inhoud.kicker.toUpperCase().split("").join(" "), M, y + 30);
    y += 58;
    // Werkzaamheid: icoon-tegel rechts naast titel en tekst
    const metIcoon = inhoud.sjabloon === "werk" || inhoud.sjabloon === "cover";
    const t = vierkant ? 170 : story ? 300 : 220;
    const tegelOnder = y + t;
    if (metIcoon) {
      const tx = W - M - t;
      const gl = g.createRadialGradient(tx + t / 2, y + t / 2, 10, tx + t / 2, y + t / 2, t);
      gl.addColorStop(0, P.gloed); gl.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gl; g.fillRect(tx - t / 2, y - t / 2, t * 2, t * 2);
      g.fillStyle = kaart; rr(g, tx, y, t, t, 40); g.fill(); g.strokeStyle = A; g.lineWidth = 3; g.stroke();
      if (inhoud.icoon?.complete && inhoud.icoon.naturalWidth) g.drawImage(inhoud.icoon, tx + t * 0.2, y + t * 0.2, t * 0.6, t * 0.6);
    }
    const tb = W - 2 * M - (metIcoon ? t + 40 : 0);
    y = blok(g, inhoud.titel, M, y, tb, 900, vierkant ? 76 : story ? 104 : 92, tekst, 1.04, 3) + 18;
    if (inhoud.tekst) y = blok(g, inhoud.tekst, M, y, metIcoon && y < tegelOnder ? tb : W - 2 * M, 500, vierkant ? 30 : story ? 44 : 34, zacht, 1.35, vierkant ? 3 : 5) + 10;
    if (metIcoon) y = Math.max(y, tegelOnder + 10);
    y += vierkant ? 26 : story ? 60 : 46;

    if (metIcoon) {
      if (inhoud.stappen?.length) {
        g.font = F(800, 24); g.fillStyle = A; g.fillText((inhoud.kop ?? "Zo gaat het").toUpperCase().split("").join("\u2009"), M, y + 24);
        y += vierkant ? 46 : 58;
        const tijdlijn = inhoud.stappen.some((st) => st.includes("|"));
        const veel = inhoud.stappen.length > 3;
        inhoud.stappen.forEach((st, i) => {
          const px = (vierkant ? 32 : story ? 46 : 36) - (veel ? 4 : 0), bol = (vierkant ? 44 : story ? 66 : 52) - (veel ? 6 : 0);
          let tekstX = M + bol + 24, regel = st;
          if (tijdlijn) {
            // Tijd als oranje pil, met een lijntje naar de volgende
            const [tijd, wat] = st.split("|");
            const pw = bol * 2.3;
            if (i < inhoud.stappen!.length - 1) { g.fillStyle = A; g.globalAlpha = 0.35; g.fillRect(M + pw / 2 - 1.5, y + bol, 3, (vierkant ? 14 : story ? 34 : 20)); g.globalAlpha = 1; }
            g.fillStyle = A; rr(g, M, y, pw, bol, bol / 2); g.fill();
            g.fillStyle = OA; g.font = F(800, bol * 0.42); g.textAlign = "center"; g.fillText(tijd, M + pw / 2, y + bol * 0.64); g.textAlign = "left";
            tekstX = M + pw + 24; regel = wat ?? "";
          } else {
            g.fillStyle = A; g.beginPath(); g.arc(M + bol / 2, y + bol / 2, bol / 2, 0, Math.PI * 2); g.fill();
            g.fillStyle = OA; g.font = F(900, bol * 0.48); g.textAlign = "center"; g.fillText(String(i + 1), M + bol / 2, y + bol * 0.67); g.textAlign = "left";
          }
          const eind = blok(g, regel, tekstX, y + (bol - px) / 2 - px * 0.12, W - M - tekstX, 600, px, tekst, 1.2, 2);
          y = Math.max(y + bol, eind) + (vierkant ? 14 : story ? 34 : 20);
        });
      }
    } else if (inhoud.sjabloon === "project" && inhoud.voortgang !== undefined) {
      const R = vierkant ? 150 : story ? 230 : 190, cx = M + R + 18, cy = y + R + 18;
      g.lineWidth = 34; g.lineCap = "round";
      g.strokeStyle = rand; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = A; g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.001, inhoud.voortgang)); g.stroke();
      g.textAlign = "center"; g.fillStyle = tekst; g.font = F(900, R * 0.6); g.fillText(`${Math.round(inhoud.voortgang * 100)}%`, cx, cy + R * 0.18);
      g.font = F(700, 24); g.fillStyle = zacht; g.fillText((inhoud.voortgangLabel ?? "").toUpperCase(), cx, cy + R * 0.18 + 48); g.textAlign = "left";
      const x0 = cx + R + 76, bw = W - M - x0, n = Math.max(1, inhoud.cijfers.length), stap = (2 * R + 36) / n;
      inhoud.cijfers.forEach((c, i) => {
        const yy = cy - R - 18 + i * stap;
        const px = vierkant ? 60 : 72;
        g.font = F(900, px); g.fillStyle = tekst; g.fillText(c.waarde, x0, yy + px * 0.85);
        g.font = F(600, 26); g.fillStyle = zacht; regels(g, c.label, bw).slice(0, 2).forEach((r, j) => g.fillText(r, x0, yy + px * 0.85 + 38 + j * 30));
      });
      y = cy + R + 60;
    } else if (inhoud.sjabloon === "mijlpaal") {
      const c = inhoud.cijfers[0];
      if (c) {
        let px = vierkant ? 240 : 300; g.font = F(900, px); while (g.measureText(c.waarde).width > W - 2 * M && px > 120) { px -= 10; g.font = F(900, px); }
        g.fillStyle = A; g.fillText(c.waarde, M - 6, y + px * 0.8);
        y += px * 0.8 + 34;
        y = blok(g, c.label, M, y, W - 2 * M, 800, vierkant ? 42 : 50, tekst, 1.1, 2) + 20;
      }
    } else if (inhoud.sjabloon === "vacature") {
      (inhoud.punten ?? []).filter(Boolean).forEach((p) => {
        const px = vierkant ? 34 : 38;
        g.fillStyle = A; rr(g, M, y + 4, 44, 44, 12); g.fill();
        g.strokeStyle = OA; g.lineWidth = 6; g.lineCap = "round"; g.lineJoin = "round";
        g.beginPath(); g.moveTo(M + 12, y + 27); g.lineTo(M + 20, y + 35); g.lineTo(M + 33, y + 17); g.stroke();
        y = blok(g, p, M + 72, y, W - 2 * M - 72, 600, px, tekst, 1.25, 2) + (vierkant ? 14 : 22);
      });
      y += 14;
    } else {
      const n = inhoud.cijfers.length || 1, gap = 24, cols = n >= 3 && !story ? 3 : Math.min(n, 2);
      const bw = (W - 2 * M - gap * (cols - 1)) / cols, bh = story ? 300 : vierkant ? 200 : 270;
      inhoud.cijfers.forEach((c, i) => {
        const x = M + (i % cols) * (bw + gap), yy = y + Math.floor(i / cols) * (bh + gap);
        g.fillStyle = kaart; rr(g, x, yy, bw, bh, 28); g.fill(); g.strokeStyle = rand; g.lineWidth = 2; g.stroke();
        g.fillStyle = A; rr(g, x + 32, yy, 56, 6, 3); g.fill();
        let px = cols === 3 ? (vierkant ? 84 : 96) : 120; g.font = F(900, px); while (g.measureText(c.waarde).width > bw - 64 && px > 48) { px -= 6; g.font = F(900, px); }
        g.fillStyle = tekst; g.fillText(c.waarde, x + 32, yy + 36 + px * 0.8);
        const lp = vierkant ? 24 : 28; g.font = F(600, lp); g.fillStyle = zacht;
        const lr = regels(g, c.label, bw - 64).slice(0, 2);
        lr.forEach((r, j) => g.fillText(r, x + 32, yy + bh - 28 - (lr.length - 1 - j) * (lp + 6)));
      });
      y += Math.ceil(n / cols) * (bh + gap) + 14;
    }

    if (inhoud.chips.length) {
      g.font = F(700, vierkant ? 24 : 28);
      const ch = vierkant ? 46 : 52;
      let x = M, rij = 0;
      for (const c of inhoud.chips.slice(0, 8)) {
        const bw = g.measureText(c).width + 48;
        if (x + bw > W - M) { x = M; rij++; if (rij > (vierkant ? 0 : 1)) break; }
        g.fillStyle = kaart; rr(g, x, y + rij * (ch + 14), bw, ch, ch / 2); g.fill(); g.strokeStyle = rand; g.lineWidth = 2; g.stroke();
        g.fillStyle = tekst; g.fillText(c, x + 24, y + rij * (ch + 14) + ch * 0.68);
        x += bw + 14;
      }
      y += (rij + 1) * (ch + 14);
    }
    return y;
  };

  const voet = () => {
    g.fillStyle = rand; g.fillRect(M, voetY - 40, W - 2 * M, 2);
    if (inhoud.oproep) {
      g.font = F(800, 30); const bw = g.measureText(inhoud.oproep).width + 56;
      g.fillStyle = A; rr(g, M, voetY - 6, bw, 60, 30); g.fill();
      g.fillStyle = OA; g.fillText(inhoud.oproep, M + 28, voetY + 34);
    } else { g.font = F(700, 26); g.fillStyle = zacht; g.fillText("Detachering & Payrolling", M, voetY + 32); }
    g.font = F(800, 26); g.fillStyle = tekst; g.textAlign = "right"; g.fillText("WIRE SOLUTIONS", W - M, voetY + 32); g.textAlign = "left";
  };

  // Eerst meten, dan de inhoud mooi verdelen tussen kop en voet (bij Story anders veel leegte onderin).
  const start = kopY + (vierkant ? 140 : 200);
  achtergrondEnKop();
  const eind = lichaam(start);
  const ruim = Math.max(0, voetY - 60 - eind);
  if (ruim > 30) { achtergrondEnKop(); lichaam(start + ruim * (story ? 0.4 : 0.3)); }
  voet();
}

// ── Caption ──────────────────────────────────────────────────────────────────
export function caption(inhoud: PostInhoud, extraTags = ""): string {
  const tags: Record<Sjabloon, string> = {
    werk: "#wiresolutions #watwijdoen #energietransitie #netbeheer #inhetveld #detachering",
    cover: "#wiresolutions #watwijdoen #energietransitie #netbeheer #inhetveld #detachering #werkenbij",
    week: "#wiresolutions #inhetveld #energietransitie #netbeheer #teamwork #detachering",
    project: "#wiresolutions #energietransitie #netbeheer #infra #projecten #detachering",
    mijlpaal: "#wiresolutions #mijlpaal #energietransitie #trots #teamwork",
    vacature: "#vacature #werkenbij #wiresolutions #afspraakmaker #bezorger #bijbaan #energietransitie",
  };
  const plaatsTags = inhoud.chips.slice(0, 4).map((c) => "#" + c.toLowerCase().replace(/[^a-z0-9]/g, "")).join(" ");
  const regelsCijfers = inhoud.sjabloon === "vacature" ? (inhoud.punten ?? []).map((p) => `✔️ ${p}`)
    : inhoud.stappen?.length ? inhoud.stappen.map((p, i) => `${i + 1}️⃣ ${p}`)
    : inhoud.cijfers.map((c) => `▪️ ${c.waarde} ${c.label}`);
  return [
    inhoud.titel, "", inhoud.tekst, "", ...regelsCijfers, "",
    inhoud.sjabloon === "vacature" ? "Interesse? Stuur ons een DM of reageer hieronder 👇"
      : inhoud.sjabloon === "werk" || inhoud.sjabloon === "cover" ? "Zin om mee te bouwen aan de energietransitie? Stuur ons een DM 👇"
      : "Elke dag in het veld voor een betrouwbaar netwerk. 🔧⚡",
    "", [...new Set(`${tags[inhoud.sjabloon]} ${extraTags} ${plaatsTags}`.split(/\s+/).filter(Boolean))].join(" "),
  ].filter((r, i, a) => !(r === "" && a[i - 1] === "")).join("\n").trim();
}
