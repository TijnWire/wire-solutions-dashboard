// "Checklist M&A Saneren" — het vel dat de opdrachtgever (Stedin) per sanering aanlevert (21-12-2026).
// ─────────────────────────────────────────────────────────────────────────────
// Het vel komt als PDF uit Excel: echte tekst, geen scan. We lezen het daarom zonder AI uit, op basis
// van waar de tekst op de pagina staat. Niet met vaste coördinaten (dan gaat het mis zodra een kolom
// een paar millimeter breder is), maar vanaf de labels: de waarde van "Werkvoorbereider" is de tekst
// rechts van dat label op dezelfde regel, tot het volgende label begint. De bewonerstabel lezen we
// onder de kop "Huisnr / Naam / Telefoonnummer / Asbest veilig?" tot het vak "Opmerkingen".
//
// Daarnaast maken we het vel opnieuw als PDF, ingevuld met wat er tijdens het afspraken maken is
// verzameld (namen, telefoonnummers, uitvoeringsdatum, afsprakenmaker) — om uit te printen.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { laadPdfjs } from "./pdfjsLaden";
import { markeer } from "./markeer";
import type { ChecklistBewoner } from "./types";

export type MAVeld = { key: string; label: string; kop: string; regels?: 1 | 2; janee?: boolean };

// kop = de eerste regel van het label zoals hij op het vel staat (zonder hoofdletters/leestekens vergeleken).
export const MA_KOP: MAVeld[] = [
  { key: "postcode", label: "Postcode", kop: "Postcode" },
  { key: "adres", label: "Adres", kop: "Adres" },
  { key: "primair", label: "Primair", kop: "Primair" },
  { key: "secundair", label: "Secundair", kop: "Secundair" },
  { key: "aantalAansluitingen", label: "Aantal aansluitingen", kop: "Aantal Aansluitingen" },
  { key: "cvz", label: "CVZ", kop: "CVZ" },
  { key: "meternrCvz", label: "Meternr CVZ", kop: "Meternr CVZ" },
  { key: "datumUitvoering", label: "Datum uitvoering", kop: "Datum uitvoering" },
];
export const MA_LINKS: MAVeld[] = [
  { key: "werkvoorbereider", label: "Werkvoorbereider", kop: "Werkvoorbereider" },
  { key: "technischSchouwer", label: "Technisch schouwer", kop: "Technisch schouwer" },
  { key: "datumSchouw", label: "Datum schouw", kop: "Datum Schouw" },
  { key: "afsprakenmaker", label: "Afsprakenmaker", kop: "Afsprakenmaker" },
];
export const MA_RECHTS: MAVeld[] = [
  { key: "diameterKabel", label: "Diameter kabel", kop: "Diameter kabel" },
  { key: "typeCentraleHak", label: "Type centrale HAK", kop: "Type centrale HAK" },
  { key: "lengteKabel", label: "Lengte kabel", kop: "Lengte kabel" },
  { key: "graafwerk", label: "Graafwerk?", kop: "Graafwerk ?", janee: true },
];
export const MA_UITERST_RECHTS: MAVeld[] = [
  { key: "typeKabel", label: "Type kabel", kop: "Type kabel" },
  { key: "datumAansluiting", label: "Datum aansluiting", kop: "Datum aansluiting" },
  { key: "centraleHakVanafGevel", label: "Centrale HAK vanaf gevel", kop: "Centrale HAK", regels: 2 },
  { key: "aantalCoups", label: "Aantal coups", kop: "Aantal Coups" },
];
export const MA_TYPE_SANERING: MAVeld = { key: "typeSanering", label: "Type sanering", kop: "Type sanering" };
export const MA_JANEE_LINKS: MAVeld[] = [
  { key: "klusbedrijf", label: "Klusbedrijf nodig?", kop: "Klusbedrijf nodig ?", janee: true },
  { key: "buko", label: "BUKO?", kop: "BUKO ?", janee: true },
  { key: "werkplan", label: "Werkplan nodig?", kop: "Werkplan nodig ?", janee: true },
  { key: "schakelplan", label: "Schakelplan?", kop: "Schakelplan ?", janee: true },
  { key: "sleutel", label: "Sleutel nodig?", kop: "Sleutel nodig ?", janee: true },
  { key: "beheerder", label: "Beheerder / Makelaar", kop: "Beheerder / Makelaar", janee: true },
  { key: "primairVerplaatsen", label: "Is het mogelijk om de primair te verplaatsen?", kop: "Is het mogelijk om de", regels: 2, janee: true },
  { key: "graafwerkTuin", label: "Graafwerkzaamheden door de tuin?", kop: "Graafwe", regels: 2, janee: true },
];
export const MA_JANEE_RECHTS: MAVeld[] = [
  { key: "lift", label: "Lift of intercom?", kop: "Lift of intercom ?", janee: true },
  { key: "winkels", label: "Winkels of garages?", kop: "Winkels of garages ?", janee: true },
  { key: "trap", label: "Trap nodig?", kop: "Trap nodig ?", janee: true },
  { key: "lasdozen", label: "Lasdozen bereikbaar?", kop: "Lasdozen bereikbaar ?", janee: true },
  { key: "secundaireStaal", label: "Secundaire staal?", kop: "Secundaire Staal?", janee: true },
  { key: "kruipluik", label: "Kruipluik?", kop: "Kruipluik ?", janee: true },
  { key: "kruipluikNieuwePrimair", label: "Zit er een kruipluik waar de nieuwe primair komt?", kop: "Zit er een kruipluik waar de", regels: 2, janee: true },
  { key: "bewonersOpDeHoogte", label: "Bewoner(s) op de hoogte?", kop: "bewoner(s) op de", regels: 2, janee: true },
];
export const MA_VELDEN: MAVeld[] = [...MA_KOP, ...MA_LINKS, ...MA_RECHTS, ...MA_UITERST_RECHTS, MA_TYPE_SANERING, ...MA_JANEE_LINKS, ...MA_JANEE_RECHTS];

export const MA_SANERING_OPTIES = "Jute / asbest / rubber / weber / KCO / reeds gesaneerd / overig:";
const LET_OP = "zijn er andere aansluitingen rechtstreeks op de HAK aangesloten? Zoals intercom, automatische deuren of portiekverlichting. Zo ja: de betreffende woningbouwvereniging / VVE informeren om deze vooraf te laten overzetten.";

export type MAGegevens = { velden: Record<string, string>; bewoners: ChecklistBewoner[]; opmerkingen: string };
export type MAUitkomst = ({ ok: true } & MAGegevens) | { ok: false; fout: string; geenMA?: boolean };

const norm = (s: string) => s.toLowerCase().replace(/[?:]/g, "").replace(/\s+/g, " ").trim();

type Stuk = { t: string; x0: number; x1: number; y: number; gebruikt?: boolean };

/** Leest een "Checklist M&A Saneren" (tekst-PDF). geenMA = dit is een ander soort PDF. */
export async function leesChecklistMAPdf(file: File): Promise<MAUitkomst> {
  let stukken: Stuk[] = [];
  try {
    const pdfjs = await laadPdfjs();
    const taak = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    const doc = await taak.promise;
    const pagina = await doc.getPage(1); // het vel staat op blad 1; daarna komen de kaart en de afgesneden rand
    const vp = pagina.getViewport({ scale: 1 });
    const inhoud = await pagina.getTextContent();
    for (const it of inhoud.items as { str?: string; transform?: number[]; width?: number }[]) {
      const t = (it.str ?? "").replace(/\s+/g, " ").trim();
      if (!t || !it.transform) continue;
      stukken.push({ t, x0: it.transform[4], x1: it.transform[4] + (it.width ?? 0), y: vp.height - it.transform[5] });
    }
    await taak.destroy();
  } catch {
    return { ok: false, fout: "Deze PDF kon niet als tekst gelezen worden." };
  }
  if (!stukken.some((s) => /checklist\s+m\s*&\s*a\s+saneren/i.test(s.t))) return { ok: false, geenMA: true, fout: "Geen Checklist M&A Saneren." };

  // Vaste teksten van het formulier zelf: nooit een waarde.
  const sjabloon = (s: Stuk) =>
    /checklist\s+m\s*&\s*a/i.test(s.t) || /^stuks$/i.test(s.t) || /^ja\s*\/\s*nee$/i.test(s.t) ||
    /^jute\s*\//i.test(s.t) || /^LET OP/i.test(s.t) || /aansluitingen rechtstree/i.test(s.t) || /woningbouwvereniging\s*\/\s*VVE/i.test(s.t);
  for (const s of stukken) if (sjabloon(s)) s.gebruikt = true;

  // Labels vinden.
  type Label = { v: MAVeld; s: Stuk; top: number; bodem: number };
  const labels: Label[] = [];
  for (const v of MA_VELDEN) {
    const k = norm(v.kop);
    const kand = stukken.filter((s) => !s.gebruikt && (norm(s.t) === k || (k.length >= 6 && norm(s.t).startsWith(k))));
    // "CVZ" komt ook voor in "Meternr CVZ": exact eerst.
    const s = kand.sort((a, b) => Math.abs(norm(a.t).length - k.length) - Math.abs(norm(b.t).length - k.length))[0];
    if (!s) continue;
    s.gebruikt = true;
    let bodem = s.y + 6;
    if (v.regels === 2) {
      const tweede = stukken.find((x) => !x.gebruikt && x !== s && x.y > s.y + 4 && x.y < s.y + 18 && x.x0 < s.x1 && x.x1 > s.x0);
      if (tweede) { tweede.gebruikt = true; bodem = tweede.y + 6; }
    }
    labels.push({ v, s, top: s.y - 7, bodem });
  }
  // De kop van de bewonerstabel en het opmerkingenvak zijn ook labels.
  const kopTabel = stukken.find((s) => norm(s.t) === "huisnr");
  const kopOpm = stukken.find((s) => norm(s.t) === "opmerkingen");
  for (const s of stukken) if (["huisnr", "naam", "telefoonnummer", "asbest veilig", "opmerkingen"].includes(norm(s.t))) s.gebruikt = true;
  if (!kopTabel) return { ok: false, fout: "In deze checklist staat geen bewonerstabel (Huisnr / Naam / Telefoonnummer)." };

  // Waarde van een label: vrije tekst rechts ervan in dezelfde band, tot het volgende label.
  const velden: Record<string, string> = Object.fromEntries(MA_VELDEN.map((v) => [v.key, ""]));
  for (const l of labels) {
    const midden = (l.top + l.bodem) / 2;
    const half = Math.max(7, (l.bodem - l.top) / 2);
    const volgende = labels
      .filter((o) => o !== l && o.s.x0 > l.s.x1 && o.top < l.bodem && o.bodem > l.top)
      .reduce((m, o) => Math.min(m, o.s.x0), Infinity);
    const waarde = stukken
      .filter((s) => !s.gebruikt && s.y < kopTabel.y - 4 && Math.abs(s.y - midden) <= half && s.x0 >= l.s.x1 - 1 && s.x0 < volgende - 1)
      .sort((a, b) => a.y - b.y || a.x0 - b.x0);
    waarde.forEach((s) => (s.gebruikt = true));
    velden[l.v.key] = waarde.map((s) => s.t).join(" ").trim();
  }
  if (velden.postcode) velden.postcode = velden.postcode.replace(/\s+/g, "").toUpperCase().replace(/^(\d{4})([A-Z]{2})$/, "$1 $2");

  // Bewonerstabel: kolommen volgen de koppen; een regel = stukken op (bijna) dezelfde hoogte.
  const kolX = (naam: string, standaard: number) => stukken.find((s) => norm(s.t) === naam)?.x0 ?? standaard;
  const xNaam = kolX("naam", 160), xTel = kolX("telefoonnummer", 360), xAsb = kolX("asbest veilig", 520);
  const grensHn = (kopTabel.x0 + xNaam) / 2, grensNaam = (xNaam + xTel) / 2, grensTel = (xTel + xAsb) / 2;
  const eindTabel = kopOpm && kopOpm.y > kopTabel.y ? kopOpm.y - 4 : Infinity;
  const inTabel = stukken.filter((s) => !s.gebruikt && s.y > kopTabel.y + 6 && s.y < eindTabel).sort((a, b) => a.y - b.y || a.x0 - b.x0);
  const regels: Stuk[][] = [];
  for (const s of inTabel) {
    const r = regels[regels.length - 1];
    if (r && Math.abs(r[0].y - s.y) < 4) r.push(s); else regels.push([s]);
  }
  const bewoners: ChecklistBewoner[] = [];
  for (const r of regels) {
    const rij = { huisnr: "", naam: "", telefoon: "", asbest: "" };
    for (const s of r) {
      s.gebruikt = true;
      const m = (s.x0 + s.x1) / 2;
      const k = m < grensHn ? "huisnr" : m < grensNaam ? "naam" : m < grensTel ? "telefoon" : "asbest";
      rij[k] = rij[k] ? `${rij[k]} ${s.t}` : s.t;
    }
    if (!rij.huisnr && !rij.naam && !rij.telefoon) continue;
    bewoners.push({ huisnr: rij.huisnr.replace(/\s+/g, "").toUpperCase(), naam: rij.naam, telefoon: rij.telefoon.replace(/[^\d+]/g, ""), opmerking: rij.asbest ? `Asbest veilig: ${rij.asbest}` : "" });
  }

  // Opmerkingen: alles onder het kopje, behalve de vaste "LET OP"-tekst.
  const opmerkingen = kopOpm
    ? stukken.filter((s) => !s.gebruikt && s.y > kopOpm.y + 4).sort((a, b) => a.y - b.y || a.x0 - b.x0).map((s) => s.t).join("\n")
    : "";

  if (!bewoners.length) return { ok: false, fout: "In deze checklist staan geen huisnummers." };
  return { ok: true, velden, bewoners, opmerkingen };
}

// ── Het vel opnieuw maken, ingevuld ──────────────────────────────────────────

const GEEL = rgb(1, 0.902, 0.6), BLAUW = rgb(0.741, 0.843, 0.933), RAND = rgb(0.15, 0.15, 0.15), GRIJS = rgb(0.55, 0.55, 0.55);
const INKT = rgb(0.05, 0.05, 0.05), ROOD = rgb(0.8, 0.07, 0.07), GROEN = rgb(0.66, 0.82, 0.56), ROZE = rgb(1, 0.8, 0.8);
const W = 595.28, H = 841.89, L = 28, R = W - 28;

// Helvetica kent alleen de Westerse tekenset: de rest weglaten in plaats van te crashen.
const veilig = (t: string) => (t ?? "").replace(/[\u2192\u2190]/g, "-").replace(/[^\x20-\x7E\xA0-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u20AC\u2026\u2022]/g, "");

function tekst(p: PDFPage, f: PDFFont, t: string, x0: number, x1: number, top: number, hoog: number, o: { max?: number; midden?: boolean; kleur?: ReturnType<typeof rgb> } = {}) {
  let s = veilig(t).replace(/\s+/g, " ").trim();
  if (!s) return;
  const ruimte = x1 - x0 - 6;
  let g = Math.min(o.max ?? 9, hoog * 0.62);
  while (g > 5.5 && f.widthOfTextAtSize(s, g) > ruimte) g -= 0.25;
  while (s.length > 1 && f.widthOfTextAtSize(s, g) > ruimte) s = s.slice(0, -2) + "…";
  const b = f.widthOfTextAtSize(s, g);
  const x = o.midden ? x0 + (x1 - x0 - b) / 2 : x0 + 3;
  p.drawText(s, { x, y: H - (top + hoog / 2) - g * 0.35, size: g, font: f, color: o.kleur ?? INKT });
}
function vak(p: PDFPage, x0: number, x1: number, top: number, hoog: number, kleur?: ReturnType<typeof rgb>) {
  p.drawRectangle({ x: x0, y: H - top - hoog, width: x1 - x0, height: hoog, color: kleur, borderColor: RAND, borderWidth: 0.6 });
}
function alinea(p: PDFPage, f: PDFFont, t: string, x0: number, x1: number, top: number, bodem: number, grootte = 9, kleur = INKT): number {
  let y = top + grootte + 3;
  for (const regel of veilig(t).split(/\n/)) {
    let huidig = "";
    for (const w of regel.split(/\s+/).filter(Boolean)) {
      const proef = huidig ? `${huidig} ${w}` : w;
      if (f.widthOfTextAtSize(proef, grootte) > x1 - x0 - 8 && huidig) {
        if (y > bodem) return y;
        p.drawText(huidig, { x: x0 + 4, y: H - y, size: grootte, font: f, color: kleur });
        y += grootte + 3.5; huidig = w;
      } else huidig = proef;
    }
    if (y > bodem) return y;
    if (huidig) p.drawText(huidig, { x: x0 + 4, y: H - y, size: grootte, font: f, color: kleur });
    y += grootte + 3.5;
  }
  return y;
}
const kleurJaNee = (w: string) => (/^ja\b/i.test(w) ? GROEN : /^nee\b/i.test(w) ? ROZE : undefined);

/** Maakt het ingevulde vel. bewoners: één regel per adres; regels die niet passen gaan naar een volgend blad. */
export async function maakChecklistMAPdf(g: MAGegevens, o: { gemaakt?: string } = {}): Promise<Blob> {
  const doc = await PDFDocument.create();
  const f = await doc.embedFont(StandardFonts.Helvetica);
  const v = await doc.embedFont(StandardFonts.HelveticaBold);
  const i = await doc.embedFont(StandardFonts.HelveticaOblique);
  const w = (k: string) => (g.velden[k] ?? "").trim();
  const bewoners = g.bewoners.filter((b) => b.huisnr || b.naam || b.telefoon);
  const PER_BLAD_1 = 14, PER_BLAD = 40;
  const bladen = 1 + Math.max(0, Math.ceil((bewoners.length - PER_BLAD_1) / PER_BLAD));

  // ── Blad 1: het volledige formulier ──
  const p = doc.addPage([W, H]);
  let y = 30;
  vak(p, L, R, y, 24, GEEL); tekst(p, v, "Checklist M&A Saneren", L, R, y, 24, { max: 15, midden: true, kleur: RAND }); y += 24;

  const c = [L, L + 82, L + 190, L + 262, R]; // kolommen van de kop
  const kopRij = (a: [string, string], b: [string, string], hoog = 18, vetWaarde = false) => {
    vak(p, c[0], c[1], y, hoog, BLAUW); tekst(p, f, a[0], c[0], c[1], y, hoog, { midden: true, kleur: RAND });
    vak(p, c[1], c[2], y, hoog); tekst(p, vetWaarde ? v : f, a[1], c[1], c[2], y, hoog, { midden: true });
    vak(p, c[2], c[3], y, hoog, BLAUW); tekst(p, f, b[0], c[2], c[3], y, hoog, { midden: true, kleur: RAND });
    vak(p, c[3], c[4], y, hoog); tekst(p, vetWaarde ? v : f, b[1], c[3], c[4], y, hoog, { midden: true });
    y += hoog;
  };
  kopRij(["Postcode", w("postcode")], ["Adres", w("adres")], 20, true);
  kopRij(["Primair", w("primair")], ["Secundair", w("secundair")]);
  kopRij(["Aantal aansluitingen", w("aantalAansluitingen") ? `${w("aantalAansluitingen")} stuks` : ""], ["CVZ / Meternr CVZ", [w("cvz"), w("meternrCvz")].filter(Boolean).join(" · ")]);
  y += 5;
  vak(p, L, L + 140, y, 22, GEEL); tekst(p, v, "Datum uitvoering", L, L + 140, y, 22, { max: 11, kleur: RAND });
  vak(p, L + 140, R, y, 22); tekst(p, v, w("datumUitvoering"), L + 140, R, y, 22, { max: 13, midden: true });
  y += 27;

  // Twee kolommen met gegevens van de schouw.
  const m = (L + R) / 2;
  const regel = (lijst: MAVeld[], x0: number, x1: number, top: number) => {
    const lb = x0 + (x1 - x0) * 0.46;
    lijst.forEach((veld, n) => {
      const t = top + n * 17;
      const waarde = w(veld.key);
      vak(p, x0, lb, t, 17, GEEL); tekst(p, f, veld.label, x0, lb, t, 17, { midden: true, kleur: RAND, max: 8 });
      vak(p, lb, x1, t, 17, veld.janee ? kleurJaNee(waarde) : undefined); tekst(p, f, waarde, lb, x1, t, 17, { midden: true });
    });
  };
  regel([...MA_LINKS], L, m, y);
  regel([...MA_RECHTS], m, R, y);
  y += 4 * 17 + 4;
  regel(MA_UITERST_RECHTS.slice(0, 2), L, m, y);
  regel(MA_UITERST_RECHTS.slice(2), m, R, y);
  y += 2 * 17 + 5;

  vak(p, L, L + 120, y, 20, BLAUW); tekst(p, v, "Type sanering", L, L + 120, y, 20, { max: 11, kleur: RAND });
  vak(p, L + 120, R, y, 20, BLAUW);
  if (w("typeSanering")) tekst(p, v, w("typeSanering"), L + 120, R, y, 20, { max: 11, midden: true });
  else tekst(p, f, MA_SANERING_OPTIES, L + 120, R, y, 20, { max: 9.5, midden: true, kleur: RAND });
  y += 20;

  const jaNee = (lijst: MAVeld[], x0: number, x1: number, top: number) => {
    const lb = x0 + (x1 - x0) * 0.5;
    lijst.forEach((veld, n) => {
      const t = top + n * 18;
      const waarde = w(veld.key);
      vak(p, x0, lb, t, 18, BLAUW); tekst(p, f, veld.label, x0, lb, t, 18, { midden: true, kleur: RAND, max: 7.5 });
      vak(p, lb, x1, t, 18, kleurJaNee(waarde)); tekst(p, f, waarde, lb, x1, t, 18, { midden: true });
    });
  };
  jaNee(MA_JANEE_LINKS, L, m, y);
  jaNee(MA_JANEE_RECHTS, m, R, y);
  y += 8 * 18 + 6;

  // Bewonerstabel
  const k = [L, L + 50, L + 215, L + 330, R];
  const tabelKop = (top: number) => {
    for (let n = 0; n < 4; n++) vak(p2(), k[n], k[n + 1], top, 16, GEEL);
    const koppen = ["Huisnr", "Naam", "Telefoonnummer", "Opmerkingen / asbest veilig"];
    koppen.forEach((t, n) => tekst(p2(), f, t, k[n], k[n + 1], top, 16, { midden: true, kleur: RAND }));
  };
  let huidigBlad = p;
  const p2 = () => huidigBlad;
  const rijen = (lijst: ChecklistBewoner[], top: number, min: number) => {
    const n = Math.max(min, lijst.length);
    for (let r = 0; r < n; r++) {
      const t = top + r * 15;
      const b = lijst[r];
      for (let q = 0; q < 4; q++) huidigBlad.drawRectangle({ x: k[q], y: H - t - 15, width: k[q + 1] - k[q], height: 15, borderColor: rgb(0.6, 0.6, 0.6), borderWidth: 0.4 });
      if (!b) continue;
      if (b.afgesproken) markeer(huidigBlad, k[0] + 0.5, H - t - 14.5, k[4] - 0.5, 14);
      tekst(huidigBlad, v, b.huisnr, k[0], k[1], t, 15, { midden: true });
      tekst(huidigBlad, f, b.naam, k[1], k[2], t, 15, { midden: true });
      tekst(huidigBlad, f, b.telefoon, k[2], k[3], t, 15, { midden: true, kleur: b.telefoon ? INKT : ROOD });
      tekst(huidigBlad, f, b.opmerking, k[3], k[4], t, 15, { max: 7.5 });
    }
    return top + n * 15;
  };
  tabelKop(y); y += 16;
  y = rijen(bewoners.slice(0, PER_BLAD_1), y, PER_BLAD_1);

  // Opmerkingen
  y += 4;
  vak(p, L, R, y, 16, GEEL); tekst(p, f, "Opmerkingen", L, R, y, 16, { midden: true, kleur: RAND }); y += 16;
  const bodem = H - 40;
  vak(p, L, R, y, bodem - y);
  let yy = y + 2;
  p.drawText("LET OP!!!!", { x: L + 4, y: H - (yy + 9), size: 7.5, font: v, color: ROOD });
  yy = alinea(p, i, LET_OP, L + 46, R, yy - 1, yy + 24, 7.5, RAND);
  alinea(p, f, g.opmerkingen || "", L, R, yy, bodem - 6, 9, ROOD);
  p.drawText(veilig(`Blad 1 van ${bladen}${o.gemaakt ? ` · ingevuld ${o.gemaakt}` : ""}`), { x: L, y: 22, size: 7, font: f, color: GRIJS });

  // ── Volgende bladen: alleen de rest van de bewonerslijst ──
  let rest = bewoners.slice(PER_BLAD_1), blad = 1;
  while (rest.length) {
    blad++;
    huidigBlad = doc.addPage([W, H]);
    let t = 30;
    vak(huidigBlad, L, R, t, 22, GEEL); tekst(huidigBlad, v, `Checklist M&A Saneren — ${w("adres")} (vervolg)`, L, R, t, 22, { max: 12, midden: true, kleur: RAND }); t += 28;
    tabelKop(t); t += 16;
    rijen(rest.slice(0, PER_BLAD), t, 0);
    rest = rest.slice(PER_BLAD);
    huidigBlad.drawText(`Blad ${blad} van ${bladen}`, { x: L, y: 22, size: 7, font: f, color: GRIJS });
  }

  const bytes = await doc.save();
  return new Blob([bytes as BlobPart], { type: "application/pdf" });
}
