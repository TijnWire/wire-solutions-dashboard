// Bodemonderzoeken — adressenlijst "brief bezorgd, nog geen afspraak".
// ─────────────────────────────────────────────────────────────────────────────
// Voor de nabelronde: per gekozen plaats de huizen waar de brief wél in de bus zit, maar nog geen
// afspraak staat. Huizen zonder brief en huizen die weigeren staan er niet in. Eén Excel met een blad
// "Alle plaatsen" en daarna een blad per plaats.

import ExcelJS from "exceljs";
import type { GasAdres } from "./types";

export type BriefLijstPlaats = { naam: string; adressen: GasAdres[] };

// Brief bezorgd én nog niet afgesproken (en niet geweigerd).
export const alleenBriefBezorgd = (lijst: GasAdres[]): GasAdres[] =>
  lijst.filter((x) => x.briefOp && x.status !== "afgesproken" && x.status !== "weigert");

const datumNL = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("nl-NL", { day: "2-digit", month: "2-digit", year: "numeric" }) : "");
const bestandsdeel = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "");
const sorteer = (a: GasAdres, b: GasAdres) =>
  a.straat.localeCompare(b.straat, "nl") || (parseInt(a.huisnummer, 10) || 0) - (parseInt(b.huisnummer, 10) || 0) || `${a.huisnummer}${a.toevoeging}`.localeCompare(`${b.huisnummer}${b.toevoeging}`, "nl");

export async function exporteerBriefBezorgdLijst(plaatsen: BriefLijstPlaats[]): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "WIRE Solutions";
  wb.created = new Date();
  const koppen = ["Plaats", "Straat", "Huisnr", "Toev.", "Postcode", "Brief bezorgd op", "Telefoon", "Opmerking"];
  const breedtes = [20, 26, 9, 7, 11, 16, 15, 36];

  const blad = (naam: string, rijen: { plaats: string; a: GasAdres }[]) => {
    const ws = wb.addWorksheet(naam.slice(0, 31));
    ws.addRow(koppen);
    const kop = ws.getRow(1);
    kop.font = { bold: true, color: { argb: "FFFFFFFF" } };
    kop.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEA580C" } };
    kop.height = 20;
    kop.alignment = { vertical: "middle" };
    breedtes.forEach((b, i) => { ws.getColumn(i + 1).width = b; });
    ws.views = [{ state: "frozen", ySplit: 1 }];
    for (const { plaats, a } of rijen) ws.addRow([plaats, a.straat, a.huisnummer, a.toevoeging, a.postcode, datumNL(a.briefOp), a.telefoon ?? "", a.opmerking ?? ""]);
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: koppen.length } };
  };

  const perPlaats = plaatsen.map((p) => ({ naam: p.naam, rijen: alleenBriefBezorgd(p.adressen).sort(sorteer).map((a) => ({ plaats: p.naam, a })) }));
  blad("Alle plaatsen", perPlaats.flatMap((p) => p.rijen));
  for (const p of perPlaats) blad(p.naam, p.rijen);

  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = url;
  const datum = new Date().toISOString().slice(0, 10);
  a.download = `Bodemonderzoek_Brief_bezorgd_geen_afspraak_${plaatsen.map((p) => bestandsdeel(p.naam)).join("_")}_${datum}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
