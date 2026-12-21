// Het checklistvel van een saneerdossier, ingevuld met alles wat tijdens het afspraken maken is
// verzameld (21-12-2026). Basis is de checklist die bij het inlezen is bewaard (de gegevens van de
// opdrachtgever); daaroverheen komen de adressen zoals ze nu in het dossier staan — met de namen en
// telefoonnummers die er onderweg bij zijn gekomen — en de uitvoeringsdatum die is afgesproken.
import type { SaneerChecklist, ChecklistBewoner } from "./types";
import type { Dossier } from "./saneerflow";
import type { FlowAdres } from "./saneerflowWerk";
import { maakChecklistMAPdf, MA_VELDEN } from "./checklistMA";
import { maakChecklistPdf } from "./checklistPdf";

type Groep = { id: string; definitieve_datum: string; toegewezen_aan: string | null };

const datumNL = (iso: string) => {
  if (!iso) return "";
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
};
const kort = (iso: string) => (iso ? iso.slice(0, 10).split("-").reverse().join("-") : "");
const huisnr = (a: FlowAdres) => `${a.huisnummer}${a.toevoeging}`.replace(/\s+/g, "").toUpperCase();
const nr = (s: string) => parseInt(s.replace(/\D/g, ""), 10) || 0;

/** De laatst ingelezen checklist van dit dossier (de nieuwste wint). */
export function checklistVanDossier(lijst: SaneerChecklist[], pd: string): SaneerChecklist | undefined {
  return lijst.filter((c) => c.pdNummer === pd).sort((a, b) => (b.bijgewerktOp || "").localeCompare(a.bijgewerktOp || ""))[0];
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
        a.belstatus === "akkoord" ? "akkoord" : a.belstatus === "weigert" ? "weigert" : "",
        dag && dag !== hoofdDag ? `uitvoering ${kort(dag)}` : !dag ? "nog geen dag" : "",
      ].filter(Boolean);
      return {
        huisnr: new Set(adressen.map((x) => x.straat)).size > 1 ? `${a.straat} ${huisnr(a)}` : huisnr(a),
        naam: a.bewoner || vroeger?.naam || "",
        telefoon: a.telefoon || vroeger?.telefoon || "",
        opmerking: [...new Set(extra)].join(" · "),
      };
    });

  const velden: Record<string, string> = { ...(checklist?.velden ?? {}) };
  const eerste = adressen[0];
  const zet = (k: string, w: string) => { if (!velden[k]?.trim() && w) velden[k] = w; };
  zet("adres", eerste ? [...new Set(adressen.map((a) => a.straat))].join(" / ") : dossier.gebouw);
  zet("postcode", eerste?.postcode ?? "");
  if (adressen.length) velden.aantalAansluitingen = String(adressen.filter((a) => !a.verwijderd).length);
  // Wat in het dossier is afgesproken gaat vóór wat er bij het inlezen stond.
  if (hoofdDag) velden.datumUitvoering = datumNL(hoofdDag);
  zet("afsprakenmaker", afsprakenmakers.join(", "));

  let blob: Blob;
  let naam: string;
  const basis = (velden.adres || dossier.gebouw || dossier.pd_nummer).replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, "_").slice(0, 50);
  if (checklist && checklist.soort !== "ma" && !("werkvoorbereider" in checklist.velden && "buko" in checklist.velden)) {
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
