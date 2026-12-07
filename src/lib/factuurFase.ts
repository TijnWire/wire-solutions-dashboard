// Fase van een factuur — één duidelijke stand per factuur, zodat je bij veel facturen ziet waar elke
// factuur zit: Concept → Goedgekeurd → Verstuurd → PV-staat bij projectleider → PV-staat retour →
// Bij administratie → Betaald. Kiest de gebruiker zelf een fase, dan geldt die; anders volgt de fase
// uit de status en de PV-staat.
import type { Factuur, FactuurFase, FactuurStatus } from "./types";
import { vandaagISO } from "./pvStaten";

export const FACTUUR_FASES: FactuurFase[] = ["Concept", "Goedgekeurd", "Verstuurd", "PV-staat bij projectleider", "PV-staat retour", "Bij administratie", "Betaald"];

export const FASE_KLEUR: Record<FactuurFase, { dot: string; badge: string }> = {
  Concept: { dot: "bg-slate-400", badge: "bg-slate-100 text-slate-700 ring-slate-200" },
  Goedgekeurd: { dot: "bg-blue-500", badge: "bg-blue-50 text-blue-700 ring-blue-200" },
  Verstuurd: { dot: "bg-violet-500", badge: "bg-violet-50 text-violet-700 ring-violet-200" },
  "PV-staat bij projectleider": { dot: "bg-amber-500", badge: "bg-amber-50 text-amber-800 ring-amber-200" },
  "PV-staat retour": { dot: "bg-lime-500", badge: "bg-lime-50 text-lime-800 ring-lime-200" },
  "Bij administratie": { dot: "bg-sky-500", badge: "bg-sky-50 text-sky-700 ring-sky-200" },
  Betaald: { dot: "bg-emerald-500", badge: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
};

export function faseVan(f: Factuur): FactuurFase {
  if (f.status === "Betaald") return "Betaald";
  if (f.fase) return f.fase;
  if (f.status === "Concept") return "Concept";
  if (f.pv) {
    if (f.pv.naarAdministratieOp) return "Bij administratie";
    if (f.pv.code || f.pv.goedgekeurdOp) return "PV-staat retour";
    return "PV-staat bij projectleider";
  }
  return f.status === "Goedgekeurd" ? "Goedgekeurd" : "Verstuurd";
}

// Wat er verandert als je een fase kiest: de status loopt mee en de PV-gegevens krijgen de juiste datums,
// zodat het PV-overzicht en het dashboard dezelfde stand laten zien.
export function wijzigingVoorFase(f: Factuur, fase: FactuurFase): Partial<Factuur> {
  const vandaag = vandaagISO();
  const status: FactuurStatus = fase === "Concept" ? "Concept" : fase === "Goedgekeurd" ? "Goedgekeurd" : fase === "Betaald" ? "Betaald" : "Verstuurd";
  const uit: Partial<Factuur> = { fase, status };
  const pv = f.pv;
  if (fase === "PV-staat bij projectleider") uit.pv = { projectleider: pv?.projectleider ?? "", email: pv?.email ?? "", verstuurdOp: pv?.verstuurdOp ?? vandaag, herinneringen: pv?.herinneringen ?? [] };
  else if (fase === "PV-staat retour") uit.pv = { projectleider: pv?.projectleider ?? "", email: pv?.email ?? "", verstuurdOp: pv?.verstuurdOp ?? vandaag, herinneringen: pv?.herinneringen ?? [], code: pv?.code, goedgekeurdOp: pv?.goedgekeurdOp ?? vandaag };
  else if (fase === "Bij administratie") uit.pv = { projectleider: pv?.projectleider ?? "", email: pv?.email ?? "", verstuurdOp: pv?.verstuurdOp ?? vandaag, herinneringen: pv?.herinneringen ?? [], code: pv?.code, goedgekeurdOp: pv?.goedgekeurdOp ?? vandaag, naarAdministratieOp: pv?.naarAdministratieOp ?? vandaag };
  return uit;
}
