// Het checklistvel van een saneerdossier, ingevuld met alles wat tijdens het afspraken maken is
// verzameld (21-12-2026). Basis is de checklist die bij het inlezen is bewaard (de gegevens van de
// opdrachtgever); daaroverheen komen de adressen zoals ze nu in het dossier staan — met de namen en
// telefoonnummers die er onderweg bij zijn gekomen — en de uitvoeringsdatum die is afgesproken.
import type { SaneerChecklist, ChecklistBewoner, DossierLogRegel } from "./types";
import { markeer } from "./markeer";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { laadPdfjs } from "./pdfjsLaden";
import type { Dossier } from "./saneerflow";
import type { FlowAdres } from "./saneerflowWerk";
import { maakChecklistMAPdf, MA_VELDEN } from "./checklistMA";
import { maakChecklistPdf } from "./checklistPdf";

type Groep = { id: string; definitieve_datum: string; toegewezen_aan: string | null };

// Uitgeschreven, zonder weekdag: "13 oktober 2026" (21-12-2026).
const kort = (iso: string) => {
  if (!iso) return "";
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
};
const huisnr = (a: FlowAdres) => `${a.huisnummer}${a.toevoeging}`.replace(/\s+/g, "").toUpperCase();
const nr = (s: string) => parseInt(s.replace(/\D/g, ""), 10) || 0;

/** De checklist van dit dossier: bij voorkeur de ingelezen PDF zelf, anders de nieuwste. */
export function checklistVanDossier(lijst: SaneerChecklist[], pd: string): SaneerChecklist | undefined {
  return lijst.filter((c) => c.pdNummer === pd)
    .sort((a, b) => Number(!!b.pdfData) - Number(!!a.pdfData) || (b.aangemaakt || "").localeCompare(a.aangemaakt || ""))[0];
}
/** Alle logregels van een dossier, nieuwste bovenaan. */
export function logboekVanDossier(lijst: SaneerChecklist[], pd: string): DossierLogRegel[] {
  return lijst.filter((c) => c.pdNummer === pd).flatMap((c) => c.logboek ?? []).sort((a, b) => b.op.localeCompare(a.op));
}
/** Een regel aan het logboek toevoegen. Heeft het dossier nog geen checklist, dan maken we een lege aan als drager. */
export function schrijfLog(
  app: { saneerChecklists: SaneerChecklist[]; addSaneerChecklist: (c: SaneerChecklist) => void; updateSaneerChecklist: (id: string, p: Partial<SaneerChecklist>) => void },
  pd: string, regel: Omit<DossierLogRegel, "id" | "op">, extra: Partial<SaneerChecklist> = {},
) {
  const nu = new Date().toISOString();
  const r: DossierLogRegel = { id: `log-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, op: nu, ...regel };
  const c = checklistVanDossier(app.saneerChecklists, pd);
  if (c) app.updateSaneerChecklist(c.id, { ...extra, logboek: [...(c.logboek ?? []), r], bijgewerktOp: nu });
  else app.addSaneerChecklist({ id: `cl-${Math.random().toString(36).slice(2, 10)}`, aangemaakt: nu, bijgewerktOp: nu, bron: "handmatig", pdNummer: pd, velden: {}, bewoners: [], opmerkingen: "", ...extra, logboek: [r] });
}

// ── Het ingelezen formulier zelf invullen ─────────────────────────────────────
// De checklist van de opdrachtgever blijft precies zoals hij is aangeleverd. Alleen wat er tijdens het
// afspraken maken bij is gekomen (naam, telefoon, opmerking per huisnummer, uitvoeringsdatum,
// afsprakenmaker) zetten we erin — in gewone zwarte letters, zoals de rest van het formulier.
type Stuk = { t: string; x0: number; x1: number; y: number; h: number };
const norm = (s: string) => s.toLowerCase().replace(/[?:]/g, "").replace(/\s+/g, " ").trim();
const ZWART = rgb(0.05, 0.05, 0.05), ROOD = rgb(0.86, 0.1, 0.1), WIT = rgb(1, 1, 1);
const veiligTekst = (t: string) => (t ?? "").replace(/[^\x20-\x7E\xA0-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u20AC\u2026]/g, "");

function past(f: PDFFont, t: string, breed: number, max: number) {
  let g = max;
  while (g > 5.5 && f.widthOfTextAtSize(t, g) > breed) g -= 0.25;
  let s = t;
  while (s.length > 1 && f.widthOfTextAtSize(s, g) > breed) s = s.slice(0, -2) + "…";
  return { s, g };
}
function wis(p: PDFPage, stukken: Stuk[]) {
  for (const k of stukken) p.drawRectangle({ x: k.x0 - 1, y: k.y - k.h * 0.28, width: k.x1 - k.x0 + 2, height: k.h * 1.25, color: WIT });
}
function zet(p: PDFPage, f: PDFFont, t: string, x0: number, x1: number, y: number, o: { midden?: boolean; max?: number; kleur?: ReturnType<typeof rgb> } = {}) {
  const tekst = veiligTekst(t).replace(/\s+/g, " ").trim();
  if (!tekst) return;
  const { s, g } = past(f, tekst, x1 - x0 - 4, o.max ?? 9);
  const b = f.widthOfTextAtSize(s, g);
  p.drawText(s, { x: o.midden ? (x0 + x1 - b) / 2 : x0 + 2, y, size: g, font: f, color: o.kleur ?? ZWART });
}

export async function vulOrigineleChecklist(pdfData: string, v: {
  rijen: { huisnr: string; naam: string; telefoon: string; opmerking: string; afgesproken?: boolean }[];
  datumUitvoering?: string; afsprakenmaker?: string;
}): Promise<Blob> {
  const b64 = pdfData.slice(pdfData.indexOf(",") + 1);
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

  // Waar staat wat? (blad 1)
  const pdfjs = await laadPdfjs();
  const taak = pdfjs.getDocument({ data: bytes.slice() });
  const docjs = await taak.promise;
  const pag = await docjs.getPage(1);
  const inhoud = await pag.getTextContent();
  const stukken: Stuk[] = [];
  for (const it of inhoud.items as { str?: string; transform?: number[]; width?: number; height?: number }[]) {
    const t = (it.str ?? "").replace(/\s+/g, " ").trim();
    if (!t || !it.transform) continue;
    const h = Math.abs(it.transform[3]) || it.height || 8;
    stukken.push({ t, x0: it.transform[4], x1: it.transform[4] + (it.width ?? 0), y: it.transform[5], h });
  }
  await taak.destroy();

  const doc = await PDFDocument.load(bytes);
  const p = doc.getPage(0);
  const breedte = p.getWidth();
  const f = await doc.embedFont(StandardFonts.Helvetica);
  const fv = await doc.embedFont(StandardFonts.HelveticaBold);

  // ── Bewonerstabel ──
  const kop = stukken.find((s) => norm(s.t) === "huisnr");
  if (kop) {
    const opDeKop = stukken.filter((s) => Math.abs(s.y - kop.y) < 4).sort((a, b) => a.x0 - b.x0);
    const mid = (s: Stuk) => (s.x0 + s.x1) / 2;
    const kol = (test: (t: string) => boolean) => opDeKop.findIndex((s) => test(norm(s.t)));
    const iHn = opDeKop.indexOf(kop);
    const iNaam = kol((t) => t === "naam"), iTel = kol((t) => t.startsWith("telefoon")), iOpm = kol((t) => t.startsWith("opmerking"));
    const grens = (i: number, kant: -1 | 1) => {
      const j = i + kant;
      if (j < 0) return Math.max(18, mid(opDeKop[i]) - (mid(opDeKop[i + 1]) - mid(opDeKop[i])) / 2);
      if (j >= opDeKop.length) return Math.min(breedte - 18, mid(opDeKop[i]) + (mid(opDeKop[i]) - mid(opDeKop[i - 1])) / 2);
      return (mid(opDeKop[i]) + mid(opDeKop[j])) / 2;
    };
    const bereik = (i: number) => (i < 0 ? null : [grens(i, -1), grens(i, 1)] as const);
    const rHn = bereik(iHn)!, rNaam = bereik(iNaam), rTel = bereik(iTel), rOpm = bereik(iOpm);
    // Einde van de tabel: het eerstvolgende opmerkingenvak onder de kop.
    const eind = stukken.filter((s) => s.y < kop.y - 8 && /^opmerkingen/i.test(s.t) && s !== opDeKop[iOpm]).sort((a, b) => b.y - a.y)[0]?.y ?? 0;
    const inKol = (r: readonly [number, number], s: Stuk) => mid(s) > r[0] && mid(s) < r[1];
    const hnStukken = stukken.filter((s) => s.y < kop.y - 3 && s.y > eind + 3 && inKol(rHn, s) && /^\d/.test(s.t)).sort((a, b) => b.y - a.y);
    const rijY = new Map(hnStukken.map((s) => [s.t.replace(/\s+/g, "").toUpperCase(), s.y]));
    const afst = hnStukken.slice(1).map((s, i) => hnStukken[i].y - s.y).filter((d) => d > 6).sort((a, b) => a - b);
    const pitch = afst.length ? afst[Math.floor(afst.length / 2)] : 18;
    let volgendeY = (hnStukken[hnStukken.length - 1]?.y ?? kop.y) - pitch;
    for (const r of v.rijen) {
      const hn = r.huisnr.replace(/\s+/g, "").toUpperCase();
      let y = rijY.get(hn);
      if (y === undefined) {
        if (volgendeY < eind + pitch * 0.6) continue; // geen lege regel meer over
        y = volgendeY; volgendeY -= pitch;
        zet(p, f, r.huisnr, rHn[0], rHn[1], y, { midden: true });
      }
      const inRij = (s: Stuk) => Math.abs(s.y - y!) < pitch / 2 - 1;
      const vul = (rng: readonly [number, number] | null, waarde: string, midden: boolean) => {
        if (!rng || !waarde.trim()) return;
        const er = stukken.filter((s) => inRij(s) && inKol(rng, s));
        // Ook wat er al stond opnieuw schrijven, dan staat alles netjes in het midden (21-12-2026).
        wis(p, er);
        zet(p, f, waarde, rng[0], rng[1], y!, { midden, max: 9 });
      };
      vul(rNaam, r.naam, true);
      vul(rTel, r.telefoon, true);
      vul(rOpm, r.opmerking, true);
      // Afgesproken: gele markeerstreep over de hele regel (ná het invullen, anders wist het wit hem weer).
      if (r.afgesproken) markeer(p, rHn[0] + 1, y - pitch * 0.32, grens(opDeKop.length - 1, 1) - 1, pitch * 0.92);
    }
  }

  // ── Uitvoeringsdatum (zoals op het formulier: groot en rood) ──
  const du = stukken.find((s) => norm(s.t) === "datum uitvoering");
  if (du && v.datumUitvoering) {
    const er = stukken.filter((s) => Math.abs(s.y - du.y) < 5 && s.x0 > du.x1 + 2);
    const huidig = er.map((s) => s.t).join(" ");
    if (norm(huidig) !== norm(v.datumUitvoering)) {
      wis(p, er);
      const x0 = er.length ? Math.min(...er.map((s) => s.x0)) - 80 : du.x1 + 40;
      const x1 = er.length ? Math.max(...er.map((s) => s.x1)) + 80 : breedte - 20;
      zet(p, fv, v.datumUitvoering, x0, x1, du.y, { midden: true, max: 11, kleur: ROOD });
    }
  }
  // ── Afsprakenmaker (alleen als het vak nog leeg is) ──
  const am = stukken.find((s) => norm(s.t) === "afsprakenmaker");
  if (am && v.afsprakenmaker) {
    const links = Math.min(...stukken.map((s) => s.x0).filter((x) => x > 10));
    const celRechts = 2 * ((am.x0 + am.x1) / 2) - links;
    const volgende = stukken.filter((s) => Math.abs(s.y - am.y) < 5 && s.x0 > celRechts + 4).sort((a, b) => a.x0 - b.x0);
    const label = volgende.find((s) => /[a-z]{4}/i.test(s.t) && s.t.length > 6);
    const eindX = label ? label.x0 - 4 : breedte / 2;
    const er = volgende.filter((s) => s.x0 < eindX);
    if (!er.length) zet(p, f, v.afsprakenmaker, celRechts, eindX, am.y, { midden: true });
  }

  const uit = await doc.save();
  return new Blob([uit as BlobPart], { type: "application/pdf" });
}

export async function downloadDossierChecklist(v: {
  dossier: Dossier; adressen: FlowAdres[]; clusters: Groep[]; checklist?: SaneerChecklist; naamVan: (id?: string | null) => string;
}): Promise<void> {
  const { dossier, adressen, clusters, checklist, naamVan } = v;
  const groepVan = (a: FlowAdres) => clusters.find((k) => k.id === a.cluster_id);

  // De uitvoeringsdatum: wat met de meeste bewoners is afgesproken, anders de geplande dag van het dossier.
  const telling = new Map<string, number>();
  for (const a of adressen) { const d = groepVan(a)?.definitieve_datum; if (d) telling.set(d, (telling.get(d) ?? 0) + 1); }
  const hoofdDag = [...telling].sort((x, y) => y[1] - x[1])[0]?.[0] || dossier.uitvoering_van || "";

  const afsprakenmakers = [...new Set(clusters.map((k) => k.toegewezen_aan).filter(Boolean).map((id) => naamVan(id)).filter((n) => n && n !== "—"))];
  const oud = new Map((checklist?.bewoners ?? []).map((b) => [b.huisnr.replace(/\s+/g, "").toUpperCase(), b]));

  const bewoners: ChecklistBewoner[] = [...adressen]
    .filter((a) => !a.verwijderd)
    .sort((a, b) => a.postcode.localeCompare(b.postcode) || a.straat.localeCompare(b.straat) || nr(a.huisnummer) - nr(b.huisnummer) || a.toevoeging.localeCompare(b.toevoeging))
    .map((a) => {
      const vroeger = oud.get(huisnr(a));
      const dag = groepVan(a)?.definitieve_datum;
      const extra = [
        vroeger?.opmerking,
        a.opmerking && !/^wijk:/i.test(a.opmerking) ? a.opmerking : "",
        // Alleen echte opmerkingen: geen automatische teksten als "nog geen dag" of "akkoord".
        dag && dag !== hoofdDag ? `uitvoering ${kort(dag)}` : "",
      ].filter(Boolean);
      return {
        huisnr: new Set(adressen.map((x) => x.straat)).size > 1 ? `${a.straat} ${huisnr(a)}` : huisnr(a),
        naam: a.bewoner || vroeger?.naam || "",
        telefoon: a.telefoon || vroeger?.telefoon || "",
        afgesproken: a.belstatus === "akkoord",
        opmerking: [...new Set(extra.flatMap((x) => String(x).split(" · ")).map((x) => x.trim()).filter((x) => x && !/^(nog geen dag|akkoord|weigert)$/i.test(x)))].join(" · "),
      };
    });

  const velden: Record<string, string> = { ...(checklist?.velden ?? {}) };
  const eerste = adressen[0];
  const zet = (k: string, w: string) => { if (!velden[k]?.trim() && w) velden[k] = w; };
  zet("adres", eerste ? [...new Set(adressen.map((a) => a.straat))].join(" / ") : dossier.gebouw);
  zet("postcode", eerste?.postcode ?? "");
  if (adressen.length) velden.aantalAansluitingen = String(adressen.filter((a) => !a.verwijderd).length);
  // Wat in het dossier is afgesproken gaat vóór wat er bij het inlezen stond.
  if (hoofdDag) velden.datumUitvoering = kort(hoofdDag);
  zet("afsprakenmaker", afsprakenmakers.join(", "));

  let blob: Blob;
  let naam: string;
  const basis = (velden.adres || dossier.gebouw || dossier.pd_nummer).replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, "_").slice(0, 50);
  if (checklist?.pdfData) {
    // De checklist zoals hij in het project staat (het ingelezen formulier), aangevuld.
    blob = await vulOrigineleChecklist(checklist.pdfData, {
      rijen: bewoners,
      datumUitvoering: hoofdDag ? kort(hoofdDag) : undefined,
      afsprakenmaker: afsprakenmakers.join(", "),
    });
    naam = `Checklist_${basis}.pdf`;
  } else if (checklist && checklist.soort !== "ma" && !("werkvoorbereider" in checklist.velden && "buko" in checklist.velden)) {
    // Een oudere "Checklist Consument Saneren": op dat formulier invullen.
    if (hoofdDag) velden.datumUitvoering = kort(hoofdDag);
    if (eerste && !velden.adres?.match(/\d/)) velden.adres = `${velden.adres}${eerste.plaats ? `, ${eerste.plaats}` : ""}`;
    blob = await maakChecklistPdf({ ...checklist, velden, bewoners });
    naam = `Checklist_${basis}.pdf`;
  } else {
    for (const v of MA_VELDEN) velden[v.key] ??= "";
    blob = await maakChecklistMAPdf({ velden, bewoners, opmerkingen: checklist?.opmerkingen ?? "" }, { gemaakt: new Date().toLocaleDateString("nl-NL") });
    naam = `Checklist_M&A_${basis}.pdf`;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = naam;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
