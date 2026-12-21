// Demo-omgeving: een nagebootste server voor Saneren (22-12-2026).
// ─────────────────────────────────────────────────────────────────────────────
// In de demo gaat er geen enkel verzoek naar de echte server. Saneren werkt met een server; die
// bootsen we hier na met dezelfde regels (zie cloudflare/saneerflow*.ts), in een eenvoudige vorm.
// De stand wordt in de demo-opslag van dit toestel bewaard, zodat hij na verversen blijft staan.

import type { Dossier } from "./saneerflow";
import type { FlowAdres, Cluster } from "./saneerflowWerk";
import { maakDemoStart } from "./demoData";

type Taak = { id: string; pd_nummer: string; cluster_id: string; soort: string; deadline: string; afgevinkt_op: string; afgevinkt_door: string; notitie: string };
type Stand = { dossiers: (Dossier & { verwijderd?: number })[]; adressen: FlowAdres[]; clusters: Cluster[]; taken: Taak[]; responsen: { adres_id: string; antwoord: string; tijdstip: string }[] };

const KEY = "wire.demoServer";
let stand: Stand | null = null;

function laad(): Stand {
  if (stand) return stand;
  try { const r = localStorage.getItem(KEY); if (r) { stand = JSON.parse(r) as Stand; return stand; } } catch { /* */ }
  const s = maakDemoStart().saneer;
  stand = { dossiers: s.dossiers, adressen: s.adressen, clusters: s.clusters, taken: [], responsen: [] };
  bewaar();
  return stand;
}
function bewaar() {
  try { localStorage.setItem(KEY, JSON.stringify(stand)); } catch { /* */ }
  if (typeof window !== "undefined") window.dispatchEvent(new Event("demo-server"));
}
export function demoServerStand(): Stand { return laad(); }
export function demoServerWijzigAdres(id: string, patch: Partial<FlowAdres>): void {
  const s = laad(); const a = s.adressen.find((x) => x.id === id); if (a) { Object.assign(a, patch); bewaar(); }
}

class Fout extends Error {}
const netPd = (x: unknown) => String(x ?? "").trim().toUpperCase().replace(/\s+/g, "");
const nu = () => new Date().toISOString();

export async function demoApi<T>(pad: string, methode: string, body: unknown): Promise<T> {
  await new Promise((k) => setTimeout(k, 60)); // een server antwoordt nooit meteen
  const s = laad();
  const url = new URL(pad, "https://demo.local");
  const p = url.pathname;
  const b = (body ?? {}) as Record<string, unknown>;
  const q = (k: string) => url.searchParams.get(k) ?? "";
  const levend = s.dossiers.filter((d) => !d.verwijderd);
  const telAdressen = (pd: string) => s.adressen.filter((a) => a.pd_nummer === pd && !a.verwijderd).length;
  const uit = (x: unknown) => x as T;

  if (p === "/saneer/dossiers" && methode === "GET") {
    return uit({ dossiers: [...levend].sort((a, b) => b.aangemaakt_op.localeCompare(a.aangemaakt_op)).map((d) => ({ ...d, adressen: telAdressen(d.pd_nummer), clusters: s.clusters.filter((k) => k.pd_nummer === d.pd_nummer).length })) });
  }
  if (p === "/saneer/dossier" && methode === "GET") {
    const d = levend.find((x) => x.pd_nummer === netPd(q("pd")));
    if (!d) throw new Fout("Dossier niet gevonden.");
    const eigen = s.adressen.filter((a) => a.pd_nummer === d.pd_nummer && !a.verwijderd);
    return uit({
      dossier: d,
      clusters: s.clusters.filter((k) => k.pd_nummer === d.pd_nummer).map((k) => ({ ...k, adressen: eigen.filter((a) => a.cluster_id === k.id).length })),
      aantallen: { totaal: eigen.length, met_telefoon: eigen.filter((a) => a.telefoon_bij_import).length, zonder_telefoon: eigen.filter((a) => !a.telefoon_bij_import).length },
    });
  }
  if (p === "/saneer/dossier" && methode === "POST") {
    const pd = netPd(b.pd_nummer);
    if (!/^PD\d+$/.test(pd)) throw new Fout(`"${pd}" is geen geldig PD-nummer. Verwacht: PD gevolgd door cijfers, bijvoorbeeld PD123456.`);
    const bestaand = s.dossiers.find((d) => d.pd_nummer === pd);
    if (bestaand && b.bijwerken !== true) throw new Fout(`Er bestaat al een dossier met nummer ${pd}.`);
    if (bestaand) Object.assign(bestaand, b, { pd_nummer: pd, bijgewerkt_op: nu() });
    else s.dossiers.push({ pd_nummer: pd, regio: String(b.regio ?? ""), opdrachtgever: String(b.opdrachtgever ?? ""), gebouw: String(b.gebouw ?? ""), omschrijving: String(b.omschrijving ?? ""), uitvoering_van: String(b.uitvoering_van ?? ""), uitvoering_tot: String(b.uitvoering_tot ?? ""), starttijd: String(b.starttijd ?? "08:00"), status: "nieuw", poster_weken_voor: 2, escalatie_ronden: 3, cluster_grens: 25, aangemaakt_door: "", aangemaakt_op: nu(), afgerond_op: "", afgeboekt_op: "", bijgewerkt_op: nu() });
    bewaar();
    return uit({ ok: true, pd_nummer: pd });
  }
  if (p === "/saneer/dossier/status" && methode === "POST") {
    const d = levend.find((x) => x.pd_nummer === netPd(b.pd_nummer)); if (!d) throw new Fout("Dossier niet gevonden.");
    d.status = String(b.status) as Dossier["status"]; d.bijgewerkt_op = nu(); bewaar();
    return uit({ ok: true, status: d.status });
  }
  if (p === "/saneer/dossier" && methode === "DELETE") {
    const d = s.dossiers.find((x) => x.pd_nummer === netPd(b.pd_nummer)); if (!d) throw new Fout("Dossier niet gevonden.");
    d.verwijderd = b.herstel === true ? 0 : 1; bewaar();
    return uit({ ok: true });
  }
  if (p === "/saneer/adressen" && methode === "GET") {
    return uit({ adressen: s.adressen.filter((a) => a.pd_nummer === netPd(q("pd")) && !a.verwijderd).sort((x, y) => x.volgorde - y.volgorde), alleenEigen: false });
  }
  if (p === "/saneer/adressen" && methode === "POST") {
    const pd = netPd(b.pd_nummer);
    const d = levend.find((x) => x.pd_nummer === pd); if (!d) throw new Fout("Dossier niet gevonden.");
    const lijst = Array.isArray(b.adressen) ? (b.adressen as Record<string, unknown>[]) : [];
    const sl = (a: { postcode?: unknown; huisnummer?: unknown; toevoeging?: unknown }) => `${String(a.postcode ?? "").replace(/\s+/g, "").toUpperCase()}|${String(a.huisnummer ?? "").trim()}|${String(a.toevoeging ?? "").trim().toLowerCase()}`;
    const bestaat = new Set(s.adressen.filter((a) => a.pd_nummer === pd && !a.verwijderd).map(sl));
    let toegevoegd = 0, overgeslagen = 0;
    for (const a of lijst) {
      if (bestaat.has(sl(a))) { overgeslagen++; continue; }
      bestaat.add(sl(a)); toegevoegd++;
      s.adressen.push({ id: String(a.id ?? `sad-${Math.random().toString(36).slice(2, 9)}`), pd_nummer: pd, cluster_id: "", volgorde: Number(a.volgorde ?? 0), straat: String(a.straat ?? ""), huisnummer: String(a.huisnummer ?? ""), toevoeging: String(a.toevoeging ?? ""), postcode: String(a.postcode ?? ""), plaats: String(a.plaats ?? ""), bewoner: String(a.bewoner ?? ""), telefoon: String(a.telefoon ?? ""), email: "", opmerking: String(a.opmerking ?? ""), telefoon_bij_import: String(a.telefoon ?? "").trim() ? 1 : 0, belstatus: "", belpogingen: 0, kaartje_op: "", bezoeken: 0 });
    }
    if (toegevoegd && d.status === "nieuw") d.status = "geimporteerd";
    bewaar();
    return uit({ ok: true, toegevoegd, overgeslagen, afgekeurd: 0 });
  }
  if (p === "/saneer/clusters/maak" && methode === "POST") {
    const pd = netPd(b.pd_nummer);
    const eigen = s.adressen.filter((a) => a.pd_nummer === pd && !a.verwijderd);
    if (!eigen.length) throw new Fout("Er staan nog geen adressen in dit dossier.");
    const groepen = new Map<string, FlowAdres[]>();
    for (const a of eigen) { const pc = a.postcode.replace(/\s+/g, "").toUpperCase() || "ONBEKEND"; groepen.set(pc, [...(groepen.get(pc) ?? []), a]); }
    const clusters: { id: string; postcode: string; naam: string; aantal: number }[] = [];
    let volg = 0;
    for (const pc of [...groepen.keys()].sort()) {
      const g = groepen.get(pc)!.sort((x, y) => (parseInt(x.huisnummer) || 0) - (parseInt(y.huisnummer) || 0));
      let k = s.clusters.find((c) => c.pd_nummer === pd && c.postcode === pc);
      const naam = `${g[0].straat} ${g[0].huisnummer}${g.length > 1 ? ` t/m ${g[g.length - 1].huisnummer}` : ""}`;
      if (!k) { k = { id: `kl-${pd}-${pc}-${Math.random().toString(36).slice(2, 6)}`, pd_nummer: pd, postcode: pc, naam, toegewezen_aan: null, definitieve_datum: "", starttijd: "08:00", handmatig: 0 }; s.clusters.push(k); }
      for (const a of g) { a.cluster_id = k.id; a.volgorde = volg++; }
      clusters.push({ id: k.id, postcode: pc, naam: k.naam, aantal: g.length });
    }
    bewaar();
    return uit({ ok: true, clusters, teGroot: [], grens: 25 });
  }
  if (p === "/saneer/clusters/toewijzen" && methode === "POST") {
    const pd = netPd(b.pd_nummer);
    for (const k of s.clusters.filter((c) => c.pd_nummer === pd)) k.toegewezen_aan = String(b.toegewezen_aan ?? "") || null;
    const d = levend.find((x) => x.pd_nummer === pd); if (d && (d.status === "nieuw" || d.status === "geimporteerd")) d.status = "verdeeld";
    bewaar();
    return uit({ ok: true });
  }
  if (p === "/saneer/cluster" && methode === "POST") {
    const k = s.clusters.find((c) => c.id === String(b.id)); if (!k) throw new Fout("Cluster niet gevonden.");
    if (b.naam !== undefined) k.naam = String(b.naam); if (b.starttijd !== undefined) k.starttijd = String(b.starttijd);
    if (b.toegewezen_aan !== undefined) k.toegewezen_aan = String(b.toegewezen_aan) || null;
    bewaar();
    return uit({ ok: true });
  }
  if (p === "/saneer/cluster" && methode === "GET") {
    const k = s.clusters.find((c) => c.id === q("id")); if (!k) throw new Fout("Cluster niet gevonden.");
    return uit({ cluster: k, dossier: levend.find((d) => d.pd_nummer === k.pd_nummer), adressen: s.adressen.filter((a) => a.cluster_id === k.id && !a.verwijderd), ronde: null, responsen: [], beschikbaarheid: [], ronden: [] });
  }
  if (p === "/saneer/cluster/datum" && methode === "POST") {
    const k = s.clusters.find((c) => c.id === String(b.cluster_id)); if (!k) throw new Fout("Cluster niet gevonden.");
    const eigen = s.adressen.filter((a) => a.cluster_id === k.id && !a.verwijderd);
    const akkoord = eigen.filter((a) => a.belstatus === "akkoord").length;
    if (akkoord < eigen.length) throw new Fout(`Nog niet iedereen is akkoord: ${akkoord} van de ${eigen.length}. Eén bewoner die niet kan, maakt de datum ongeldig.`);
    k.definitieve_datum = String(b.datum);
    const d = levend.find((x) => x.pd_nummer === k.pd_nummer);
    if (d && s.clusters.filter((c) => c.pd_nummer === d.pd_nummer).every((c) => c.definitieve_datum)) d.status = "datum_akkoord";
    bewaar();
    return uit({ ok: true, datum: k.definitieve_datum, dossierRond: true });
  }
  if (p === "/saneer/adres" && methode === "POST") {
    const a = s.adressen.find((x) => x.id === String(b.id)); if (!a) throw new Fout("Adres niet gevonden.");
    const patch = (b.patch ?? {}) as Partial<FlowAdres>;
    for (const v of ["bewoner", "telefoon", "email", "opmerking", "belstatus", "kaartje_op"] as const) if (patch[v] !== undefined) (a as Record<string, unknown>)[v] = String(patch[v] ?? "");
    if (patch.belpogingen !== undefined) a.belpogingen = Number(patch.belpogingen) || 0;
    if (patch.bezoeken !== undefined) a.bezoeken = Number(patch.bezoeken) || 0;
    if (patch.verwijderd !== undefined) a.verwijderd = patch.verwijderd ? 1 : 0;
    const d = levend.find((x) => x.pd_nummer === a.pd_nummer);
    if (d && patch.belstatus === "akkoord" && (d.status === "verdeeld" || d.status === "geimporteerd")) d.status = "in_uitvoering";
    bewaar();
    return uit({ ok: true });
  }
  if (p === "/saneer/respons" && methode === "POST") {
    const a = s.adressen.find((x) => x.id === String(b.adres_id)); if (!a) throw new Fout("Adres niet gevonden.");
    s.responsen.push({ adres_id: a.id, antwoord: String(b.antwoord), tijdstip: nu() });
    if (b.antwoord === "akkoord") a.belstatus = "akkoord";
    for (const v of ["bewoner", "telefoon", "opmerking"] as const) { const w = String(b[v] ?? "").trim(); if (w) a[v] = w; }
    bewaar();
    return uit({ ok: true, na_afsluiten: false, stand: {} });
  }
  if (p === "/saneer/ronde" && methode === "POST") return uit({ ok: true, ronde: { id: `rd-${Date.now()}`, nummer: 1 } });
  if (p === "/saneer/bellijst" && methode === "GET") return uit({ adressen: s.adressen.filter((a) => a.pd_nummer === netPd(q("pd")) && !a.verwijderd && a.telefoon.trim()) });
  if (p === "/saneer/taken" && methode === "GET") return uit({ taken: s.taken.filter((t) => !q("pd") || t.pd_nummer === netPd(q("pd"))) });
  if (p === "/saneer/taak" && methode === "POST") { const t = s.taken.find((x) => x.id === String(b.id)); if (t) { t.afgevinkt_op = b.afvinken === false ? "" : nu(); bewaar(); } return uit({ ok: true }); }
  if (p === "/saneer/afronden" && methode === "POST") {
    const d = levend.find((x) => x.pd_nummer === netPd(b.pd_nummer)); if (!d) throw new Fout("Dossier niet gevonden.");
    if (b.afboeken === true) { d.status = "afgeboekt"; d.afgeboekt_op = nu(); } else { d.status = "afgerond"; d.afgerond_op = nu(); }
    bewaar();
    return uit({ ok: true });
  }
  if (p === "/saneer/mapping" && methode === "GET") return uit({ mapping: null });
  if (p === "/saneer/afgekeurd" && methode === "GET") return uit({ regels: [] });
  if (p === "/saneer/cluster/splits" && methode === "POST") return uit({ ok: true });
  // Alles daarbuiten (bodem-server, rechten, audit, …) bestaat in de demo niet: netjes leeg.
  if (methode === "GET") return uit({});
  return uit({ ok: true });
}
