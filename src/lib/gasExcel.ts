// Excel-exports voor Gasleidingen: de planning voor Stedin en de adreslijst met "brief afgeleverd".
import type { GasAdres, GasProject } from "./types";
import { GAS_BLOKKEN, sorteerAdressen } from "./gas";

const bestandsdeel = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "") || "gasleidingen";
const datumNL = (s?: string) => (s ? new Date(s + "T00:00:00").toLocaleDateString("nl-NL", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" }) : "");
const ORANJE = "FFEA580C";

async function bewaar(wb: import("exceljs").Workbook, naam: string) {
  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = naam;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function kop(ws: import("exceljs").Worksheet, titel: string, sub: string, kolommen: { header: string; width: number }[]) {
  ws.columns = kolommen.map((k) => ({ width: k.width }));
  ws.mergeCells(1, 1, 1, kolommen.length);
  ws.getCell(1, 1).value = titel;
  ws.getCell(1, 1).font = { bold: true, size: 14 };
  ws.mergeCells(2, 1, 2, kolommen.length);
  ws.getCell(2, 1).value = sub;
  ws.getCell(2, 1).font = { color: { argb: "FF64748B" } };
  const r = ws.getRow(4);
  kolommen.forEach((k, i) => { r.getCell(i + 1).value = k.header; });
  r.font = { bold: true, color: { argb: "FFFFFFFF" } };
  r.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ORANJE } }; });
  ws.views = [{ state: "frozen", ySplit: 4 }];
}

export async function exporteerGasPlanning(p: GasProject, adressen: GasAdres[]) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Planning");
  kop(ws, `Planning vervangen gasleidingen – ${p.naam}`, `${p.pdNummer ? `${p.pdNummer} · ` : ""}${p.ploegen} ${p.ploegen === 1 ? "ploeg" : "ploegen"} · per tijdsblok ${p.ploegen} ${p.ploegen === 1 ? "afspraak" : "afspraken"}`,
    [{ header: "Datum", width: 18 }, { header: "Tijdsblok", width: 14 }, { header: "Straat", width: 28 }, { header: "Huisnr.", width: 9 }, { header: "Toev.", width: 7 }, { header: "Postcode", width: 10 }, { header: "Plaats", width: 18 }, { header: "Telefoon", width: 15 }, { header: "Opmerking", width: 36 }]);
  const volg = (b?: string) => GAS_BLOKKEN.findIndex((x) => x.key === b);
  const lijst = adressen.filter((a) => a.status === "afgesproken" && a.datum).sort((a, b) => (a.datum ?? "").localeCompare(b.datum ?? "") || volg(a.blok) - volg(b.blok) || sorteerAdressen(a, b));
  let vorige = "";
  for (const a of lijst) {
    const r = ws.addRow([a.datum === vorige ? "" : datumNL(a.datum), GAS_BLOKKEN.find((x) => x.key === a.blok)?.label ?? "", a.straat, a.huisnummer, a.toevoeging, a.postcode, a.plaats, a.telefoon ?? "", a.opmerking ?? ""]);
    if (a.datum !== vorige) r.getCell(1).font = { bold: true };
    vorige = a.datum ?? "";
  }
  await bewaar(wb, `Planning_Gasleidingen_${bestandsdeel(p.naam)}.xlsx`);
}

// Adreslijst (21-12-2026): per straat, met brief bezorgd, status en afspraak uit de actuele stand.
// Afgesproken = lichtgroen gemarkeerd, isolatie = lichtrood — licht genoeg dat alles goed leesbaar blijft.
// inclIsolatie=false laat de adressen met isolatie weg (alleen wat wij nu kunnen uitvoeren).
export async function exporteerGasAdreslijst(p: GasProject, adressen: GasAdres[], o: { inclIsolatie?: boolean } = {}) {
  const incl = o.inclIsolatie !== false;
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Adreslijst");
  const lijst = [...adressen].filter((a) => incl || a.status !== "weigert").sort((x, y) => sorteerAdressen(x, y) || x.volgorde - y.volgorde);
  const nIso = adressen.filter((a) => a.status === "weigert").length;
  const nAf = adressen.filter((a) => a.status === "afgesproken").length;
  kop(ws, `Adreslijst – Vervangen gas, ${p.naam}${incl ? "" : " (excl. isolatie)"}`,
    `${lijst.length} adressen · ${nAf} afgesproken · ${nIso} met isolatie${incl ? "" : " (weggelaten)"} · stand ${new Date().toLocaleDateString("nl-NL")}`,
    [{ header: "Straat", width: 28 }, { header: "Huisnr.", width: 9 }, { header: "Toev.", width: 7 }, { header: "Postcode", width: 10 }, { header: "Plaats", width: 18 }, { header: "Brief afgeleverd", width: 16 }, { header: "Status", width: 16 }, { header: "Afspraak", width: 26 }, { header: "Telefoon", width: 15 }, { header: "Opmerking", width: 32 }]);
  const STATUS: Record<string, string> = { open: "Nog afspreken", niet_thuis: "Niet thuis", afgesproken: "Afgesproken", weigert: "Isolatie", vrij: "Afgesproken" };
  const GROEN = "FFD9F2DF", ROOD = "FFFBDADA";
  for (const a of lijst) {
    const r = ws.addRow([a.straat, a.huisnummer, a.toevoeging, a.postcode, a.plaats, a.briefOp ? "ja" : "nee", STATUS[a.status] ?? "", a.status === "afgesproken" && a.datum ? `${datumNL(a.datum)} ${GAS_BLOKKEN.find((x) => x.key === a.blok)?.kort ?? ""}` : "", a.telefoon ?? "", a.opmerking ?? ""]);
    const kleur = a.status === "afgesproken" || a.status === "vrij" ? GROEN : a.status === "weigert" ? ROOD : "";
    if (kleur) r.eachCell({ includeEmpty: true }, (c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: kleur } }; });
    r.getCell(6).font = { bold: true, color: { argb: a.briefOp ? "FF15803D" : "FFB91C1C" } };
    if (a.status === "weigert") r.getCell(7).font = { bold: true, color: { argb: "FFB91C1C" } };
    if (a.status === "afgesproken") r.getCell(7).font = { bold: true, color: { argb: "FF15803D" } };
  }
  // Legenda onderaan
  ws.addRow([]);
  const l1 = ws.addRow(["Afgesproken"]); l1.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: GROEN } };
  if (incl) { const l2 = ws.addRow(["Isolatie — vooralsnog geen afspraak"]); l2.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: ROOD } }; }
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: 10 } };
  await bewaar(wb, `Adreslijst_Gasleidingen_${bestandsdeel(p.naam)}${incl ? "_incl_isolatie" : "_excl_isolatie"}.xlsx`);
}
