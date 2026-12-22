// Demo-omgeving: de fictieve collega's en wat zij "in het systeem hebben ingediend" (22-12-2026).
// ─────────────────────────────────────────────────────────────────────────────
// Alles wordt opgebouwd als een reeks handelingen van medewerkers: brief bezorgd, gebeld en een
// afspraak gemaakt, kaartje in de bus, uren ingevuld, verlof aangevraagd. Elke handeling komt in het
// logboek én verandert de gegevens. Zo kan de demo achteraf controleren of de cijfers op de pagina's
// precies overeenkomen met wat de collega's hebben ingediend (zie DemoInzichten).
// Vaste toevalsgenerator: iedere demo begint met dezelfde beginstand.

import type { Brievenronde, GasAdres, GasProject, Schouwafspraak, SchouwMap, Urenregel, User, Verlof } from "./types";
import type { Dossier } from "./saneerflow";
import type { FlowAdres, Cluster } from "./saneerflowWerk";
const normPlaats = (s: string): string => (s ?? "").trim().replace(/\s+/g, " ").toLowerCase(); // zelfde als lib/schouw (hier los, om een kringverwijzing te vermijden)

export type DemoModule = "Bodem" | "Gas" | "Saneren" | "Schouw" | "Uren" | "Verlof" | "Brieven";
export type DemoGebeurtenis = { id: string; op: string; wie: string; module: DemoModule; actie: string; wat: string; sleutel: string; waarde?: number };

export const DEMO_LEIDING = { id: "d-tijn", naam: "Tijn den Haan" };
export const DEMO_PLANNER = { id: "d-esra", naam: "Esra Kaya" };
export const DEMO_MEDEWERKERS = [
  { id: "d-sanne", naam: "Sanne Visser" },
  { id: "d-youssef", naam: "Youssef Amrani" },
  { id: "d-lotte", naam: "Lotte de Graaf" },
  { id: "d-daan", naam: "Daan Mulder" },
  { id: "d-priya", naam: "Priya Ramdin" },
];
export const DEMO_IEDEREEN = [DEMO_LEIDING, DEMO_PLANNER, ...DEMO_MEDEWERKERS];
export const demoNaam = (id?: string | null) => DEMO_IEDEREEN.find((x) => x.id === id)?.naam ?? (id || "—");

// ── Hulpjes ──
function rng(zaad: number) {
  let a = zaad >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const isoDag = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export function werkdag(vanaf: Date, n: number): string {
  // n werkdagen vanaf vandaag (negatief = terug in de tijd), weekenden overslaan.
  const d = new Date(vanaf); d.setHours(12, 0, 0, 0);
  const stap = n < 0 ? -1 : 1;
  let over = Math.abs(n);
  while (over > 0) { d.setDate(d.getDate() + stap); const w = d.getDay(); if (w !== 0 && w !== 6) over--; }
  if (n === 0) { while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1); }
  return isoDag(d);
}
const tijdstip = (dag: string, uur: number, min = 0) => new Date(`${dag}T${String(uur).padStart(2, "0")}:${String(min).padStart(2, "0")}:00`).toISOString();
const telefoon = (r: () => number) => `06${Math.floor(10000000 + r() * 89999999)}`;
const ACHTERNAMEN = ["Jansen", "de Boer", "Bakker", "Smit", "Meijer", "de Jong", "Mulder", "Bos", "Vos", "Peters", "Hendriks", "van Dijk", "Kok", "Brouwer", "Dekker", "Willems", "Verhoeven", "Koster", "Prins", "Huisman"];

export type DemoStart = {
  users: User[];
  schouwMappen: SchouwMap[];
  schouwafspraken: Schouwafspraak[];
  gasProjecten: GasProject[];
  gasAdressen: GasAdres[];
  urenstaat: Urenregel[];
  verlof: Verlof[];
  rondes: Brievenronde[];
  saneer: { dossiers: Dossier[]; adressen: FlowAdres[]; clusters: Cluster[] };
  log: DemoGebeurtenis[];
};

export function maakDemoStart(nu = new Date()): DemoStart {
  const r = rng(20261222);
  const kies = <T,>(l: T[]) => l[Math.floor(r() * l.length)];
  const log: DemoGebeurtenis[] = [];
  let n = 0;
  const meld = (g: Omit<DemoGebeurtenis, "id">) => log.push({ ...g, id: `ev-${++n}` });
  const aangemaakt = tijdstip(werkdag(nu, -15), 8);

  // ── Team ──
  const persoon = (id: string, naam: string, rol: User["rol"], functie: string): User => ({
    id, naam, rol, functie, email: `${naam.split(" ")[0].toLowerCase()}@demo.wiresolutions.nl`,
    initialen: naam.split(" ").map((d) => d[0]).filter((c) => /[A-Z]/.test(c)).slice(0, 2).join(""),
    wachtwoordHash: "demo", wachtwoordSalt: "demo", wachtwoordIter: 1, bijgewerktOp: aangemaakt,
  });
  const users: User[] = [
    persoon(DEMO_LEIDING.id, DEMO_LEIDING.naam, "eigenaar", "Leiding"),
    persoon(DEMO_PLANNER.id, DEMO_PLANNER.naam, "beheer", "Planning"),
    ...DEMO_MEDEWERKERS.map((m) => persoon(m.id, m.naam, "monteur", "Medewerker")),
  ];

  // ── Bodemonderzoeken: twee plaatsen, brieven + bellen → afspraak in de planning ──
  const schouwMappen: SchouwMap[] = [];
  const schouwafspraken: Schouwafspraak[] = [];
  const gasAdressen: GasAdres[] = [];
  const TIJDEN = ["08:00", "10:00", "13:00", "15:00"];
  const plaatsen = [
    { naam: "Lindewijk", wie: "d-sanne", pd: "PD800101", straten: [["Esdoornlaan", 24], ["Wilgenhof", 12]] as [string, number][], pc: "4141" },
    { naam: "Esvelde", wie: "d-youssef", pd: "PD800102", straten: [["Molenweg", 20], ["Raadhuisplein", 8]] as [string, number][], pc: "4142" },
  ];
  for (const pl of plaatsen) {
    const sleutel = normPlaats(pl.naam);
    schouwMappen.push({ id: `sm-demo-${sleutel}`, naam: pl.naam, aangemaakt, bijgewerktOp: aangemaakt, soort: "bodem", toegewezenAan: pl.wie, pdNummer: pl.pd, pdOp: aangemaakt });
    let volg = 0;
    for (const [straat, aantal] of pl.straten) {
      for (let nr = 1; nr <= aantal; nr++) {
        const id = `gas-demo-${sleutel}-${straat.toLowerCase()}-${nr}`;
        const a: GasAdres = { id, projectId: `bodem:${sleutel}`, volgorde: ++volg, straat, huisnummer: String(nr), toevoeging: "", postcode: `${pl.pc}${kies(["AB", "AC", "AD"])}`, plaats: pl.naam, status: "open", bijgewerktOp: aangemaakt };
        const adres = `${straat} ${nr}, ${pl.naam}`;
        if (r() < 0.92) {
          const dag = werkdag(nu, -10 + Math.floor(r() * 4));
          a.briefOp = tijdstip(dag, 9 + Math.floor(r() * 6)); a.briefDoor = pl.wie;
          meld({ op: a.briefOp, wie: pl.wie, module: "Bodem", actie: "Brief bezorgd", wat: adres, sleutel: "bodem.brief" });
          const k = r();
          const gebeld = tijdstip(werkdag(nu, -5 + Math.floor(r() * 4)), 10 + Math.floor(r() * 6));
          if (k < 0.58) {
            const datum = werkdag(nu, -3 + Math.floor(r() * 12));
            const tel = telefoon(r);
            a.telefoon = tel;
            schouwafspraken.push({ id: `sa-demo-${id}`, straat, huisnummer: String(nr), postcode: a.postcode, plaats: pl.naam, contactNaam: `Fam. ${kies(ACHTERNAMEN)}`, telefoon: tel, datum, tijd: kies(TIJDEN), soort: "bodem", toegewezenAan: pl.wie, status: "Ingepland", notitie: "", aangemaakt: gebeld, aangemaaktDoor: pl.wie, pdNummer: pl.pd });
            meld({ op: gebeld, wie: pl.wie, module: "Bodem", actie: "Afspraak gemaakt", wat: `${adres} · ${datum}`, sleutel: "bodem.afspraak" });
          } else if (k < 0.66) {
            a.status = "weigert";
            meld({ op: gebeld, wie: pl.wie, module: "Bodem", actie: "Bewoner weigert", wat: adres, sleutel: "bodem.weigert" });
          } else if (k < 0.71) {
            a.status = "vrij"; a.naam = `Fam. ${kies(ACHTERNAMEN)}`;
            meld({ op: gebeld, wie: pl.wie, module: "Bodem", actie: "Plant zelf vrij in", wat: adres, sleutel: "bodem.vrij" });
          }
        }
        gasAdressen.push(a);
      }
    }
  }

  // ── Gasleidingen: één project, brieven, afspraken per dagdeel, niet thuis, isolatie ──
  const gp: GasProject = { id: "gp-demo-lindewijk", naam: "Lindewijk (demo)", aangemaakt, bijgewerktOp: aangemaakt, ploegen: 2, vanaf: werkdag(nu, -8), tot: werkdag(nu, 25), belnummer: "088 000 00 00", pdNummer: "PD800201", toegewezenAan: "d-daan", extraToegewezen: ["d-priya"] };
  const gasWie = ["d-daan", "d-priya"];
  let gvolg = 0;
  for (const [straat, aantal] of [["Beukenstraat", 30], ["Kastanjelaan", 20]] as [string, number][]) {
    for (let nr = 1; nr <= aantal; nr++) {
      const wie = gasWie[nr % 2];
      const a: GasAdres = { id: `gas-demo-gp-${straat.toLowerCase()}-${nr}`, projectId: gp.id, volgorde: ++gvolg, straat, huisnummer: String(nr), toevoeging: "", postcode: `4141${straat === "Beukenstraat" ? "BE" : "KA"}`, plaats: "Lindewijk", status: "open", bijgewerktOp: aangemaakt };
      const adres = `${straat} ${nr}`;
      if (r() < 0.15) {
        a.status = "weigert";
        meld({ op: tijdstip(werkdag(nu, -12), 9), wie: DEMO_PLANNER.id, module: "Gas", actie: "Isolatie (lijst opdrachtgever)", wat: adres, sleutel: "gas.isolatie" });
      } else if (r() < 0.95) {
        a.briefOp = tijdstip(werkdag(nu, -9 + Math.floor(r() * 3)), 9 + Math.floor(r() * 7)); a.briefDoor = wie;
        meld({ op: a.briefOp, wie, module: "Gas", actie: "Brief bezorgd", wat: adres, sleutel: "gas.brief" });
        const k = r();
        const moment = tijdstip(werkdag(nu, -5 + Math.floor(r() * 5)), 9 + Math.floor(r() * 8));
        if (k < 0.6) {
          a.status = "afgesproken"; a.datum = werkdag(nu, -4 + Math.floor(r() * 18)); a.blok = r() < 0.5 ? "ochtend" : "middag";
          a.via = r() < 0.75 ? "telefoon" : "deur"; a.telefoon = telefoon(r); a.afgesprokenOp = moment; a.afgesprokenDoor = wie;
          meld({ op: moment, wie, module: "Gas", actie: `Afspraak (${a.via})`, wat: `${adres} · ${a.datum} ${a.blok}`, sleutel: "gas.afspraak" });
        } else if (k < 0.78) {
          a.status = "niet_thuis"; a.bezoeken = [{ op: moment, door: wie }];
          meld({ op: moment, wie, module: "Gas", actie: "Niet thuis", wat: adres, sleutel: "gas.nietThuis" });
        }
      }
      gasAdressen.push(a);
    }
  }

  // ── Schouwafspraken (Rotterdam): ingepland, uitgevoerd, geannuleerd, nog in te plannen ──
  schouwMappen.push({ id: "sm-demo-rotterdam", naam: "Rotterdam Demo", aangemaakt, bijgewerktOp: aangemaakt, toegewezenAan: "d-lotte" });
  const sStraten = ["Lijnbaan", "Coolsingel", "Witte de Withstraat", "Mathenesserlaan", "Kruiskade"];
  for (let i = 0; i < 18; i++) {
    const straat = sStraten[i % sStraten.length], nr = String(10 + i * 3);
    const planDag = i < 15 ? werkdag(nu, -6 + Math.floor(i * 0.8)) : "";
    const verleden = planDag && planDag < isoDag(nu);
    const status: Schouwafspraak["status"] = !planDag ? "In te plannen" : verleden ? (i % 7 === 3 ? "Geannuleerd" : "Uitgevoerd") : "Ingepland";
    const ingepland = tijdstip(werkdag(nu, -9 + (i % 3)), 11);
    schouwafspraken.push({ id: `sa-demo-rot-${i + 1}`, straat, huisnummer: nr, postcode: "3011AA", plaats: "Rotterdam Demo", contactNaam: `Dhr./mevr. ${kies(ACHTERNAMEN)}`, telefoon: telefoon(r), datum: planDag, tijd: planDag ? kies(["08:00", "09:30", "11:00", "13:30", "15:00"]) : "", toegewezenAan: "d-lotte", status, notitie: "", aangemaakt: ingepland, aangemaaktDoor: DEMO_PLANNER.id });
    if (planDag) meld({ op: ingepland, wie: DEMO_PLANNER.id, module: "Schouw", actie: "Schouw ingepland", wat: `${straat} ${nr} · ${planDag}`, sleutel: "schouw.gepland" });
    else meld({ op: ingepland, wie: DEMO_PLANNER.id, module: "Schouw", actie: "Schouw aangemeld (nog in te plannen)", wat: `${straat} ${nr}`, sleutel: "schouw.inTePlannen" });
    if (status === "Uitgevoerd") meld({ op: tijdstip(planDag, 16), wie: "d-lotte", module: "Schouw", actie: "Schouw uitgevoerd", wat: `${straat} ${nr}`, sleutel: "schouw.uitgevoerd" });
    if (status === "Geannuleerd") meld({ op: tijdstip(planDag, 8), wie: "d-lotte", module: "Schouw", actie: "Schouw geannuleerd", wat: `${straat} ${nr}`, sleutel: "schouw.geannuleerd" });
  }

  // ── Saneren: twee dossiers op de (nagebootste) server ──
  const dossier = (pd: string, gebouw: string, status: Dossier["status"], van: string): Dossier => ({
    pd_nummer: pd, regio: "Utrecht", opdrachtgever: "Stedin", gebouw, omschrijving: "", uitvoering_van: van, uitvoering_tot: van, starttijd: "08:00",
    status, poster_weken_voor: 2, escalatie_ronden: 3, cluster_grens: 25, aangemaakt_door: DEMO_PLANNER.id, aangemaakt_op: aangemaakt, afgerond_op: "", afgeboekt_op: "", bijgewerkt_op: aangemaakt,
  });
  const sDossiers = [dossier("PD900101", "Lindelaan 2-24", "in_uitvoering", werkdag(nu, 12)), dossier("PD900102", "Kerkplein 1-15", "datum_akkoord", werkdag(nu, 6))];
  const sClusters: Cluster[] = [
    { id: "kl-demo-1", pd_nummer: "PD900101", postcode: "4141LL", naam: "Lindelaan 2 t/m 24", toegewezen_aan: "d-priya", definitieve_datum: "", starttijd: "08:00", handmatig: 0 },
    { id: "kl-demo-2", pd_nummer: "PD900102", postcode: "4141KP", naam: "Kerkplein 1 t/m 15", toegewezen_aan: "d-sanne", definitieve_datum: sDossiers[1].uitvoering_van, starttijd: "08:00", handmatig: 0 },
  ];
  const sAdressen: FlowAdres[] = [];
  const maakSaneer = (pd: string, cl: Cluster, straat: string, nrs: number[], wie: string, kansAkkoord: number) => {
    nrs.forEach((nr, i) => {
      const heeftTel = r() < 0.7;
      const a: FlowAdres = { id: `sad-demo-${pd}-${nr}`, pd_nummer: pd, cluster_id: cl.id, volgorde: i, straat, huisnummer: String(nr), toevoeging: "", postcode: cl.postcode, plaats: "Lindewijk", bewoner: r() < 0.6 ? kies(ACHTERNAMEN) : "", telefoon: heeftTel ? telefoon(r) : "", email: "", opmerking: "", telefoon_bij_import: heeftTel ? 1 : 0, belstatus: "", belpogingen: 0, kaartje_op: "", bezoeken: 0 };
      const adres = `${straat} ${nr}`;
      if (!heeftTel) {
        const kaarten = 1 + Math.floor(r() * 2);
        const dagen: string[] = [];
        for (let k = 0; k < kaarten; k++) { const dag = werkdag(nu, -6 + k * 2); dagen.push(dag); meld({ op: tijdstip(dag, 11 + k), wie, module: "Saneren", actie: "Kaartje in de bus", wat: adres, sleutel: "saneer.kaartje" }); }
        a.kaartje_op = dagen.join(","); a.bezoeken = kaarten;
        if (r() < kansAkkoord * 0.6) { a.telefoon = telefoon(r); a.belstatus = "akkoord"; meld({ op: tijdstip(werkdag(nu, -1), 14), wie, module: "Saneren", actie: "Afgesproken (teruggebeld na kaartje)", wat: adres, sleutel: "saneer.akkoord" }); }
      } else if (r() < kansAkkoord) {
        a.belstatus = "akkoord";
        meld({ op: tijdstip(werkdag(nu, -4 + Math.floor(r() * 3)), 10 + Math.floor(r() * 5)), wie, module: "Saneren", actie: "Afgesproken (gebeld)", wat: adres, sleutel: "saneer.akkoord" });
      }
      sAdressen.push(a);
    });
  };
  maakSaneer("PD900101", sClusters[0], "Lindelaan", [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24], "d-priya", 0.55);
  maakSaneer("PD900102", sClusters[1], "Kerkplein", Array.from({ length: 15 }, (_, i) => i + 1), "d-sanne", 1.01);
  // Kerkplein: iedereen akkoord, dus ook wie alleen een kaartje had is uiteindelijk gebeld.
  for (const a of sAdressen.filter((x) => x.pd_nummer === "PD900102" && x.belstatus !== "akkoord")) {
    a.telefoon = a.telefoon || telefoon(r); a.belstatus = "akkoord";
    meld({ op: tijdstip(werkdag(nu, -1), 15), wie: "d-sanne", module: "Saneren", actie: "Afgesproken (teruggebeld na kaartje)", wat: `${a.straat} ${a.huisnummer}`, sleutel: "saneer.akkoord" });
  }

  // ── Brieven: één opdracht (ordernummer van 8 cijfers), de straten verdeeld over twee medewerkers ──
  const rondes: Brievenronde[] = [];
  const bStraten: [string, number, string][] = [["Kalverstraat", 18, "d-lotte"], ["Spuistraat", 12, "d-lotte"], ["Herengracht", 22, "d-youssef"], ["Prinsenhof", 10, "d-youssef"]];
  for (const [straat, aantal, wie] of bStraten) {
    const adressen = Array.from({ length: aantal }, (_, i) => {
      const nr = i + 1;
      const gegooid = r() < 0.7;
      const op = gegooid ? tijdstip(werkdag(nu, -2 + Math.floor(r() * 2)), 10 + Math.floor(r() * 6)) : undefined;
      if (gegooid) meld({ op: op!, wie, module: "Brieven", actie: "Brief gegooid", wat: `${straat} ${nr}`, sleutel: "brief.gegooid" });
      return { id: `adr-demo-${straat.toLowerCase()}-${nr}`, huisnummer: nr, toevoeging: "", type: "woning" as const, status: (gegooid ? "Gegooid" : "Te doen") as Brievenronde["adressen"][number]["status"], ontbreekt: false, notitie: "", gegooidOp: op, gegooidDoor: gegooid ? wie : undefined };
    });
    const blanco = Math.floor(r() * 3);
    if (blanco) meld({ op: tijdstip(werkdag(nu, -1), 16), wie, module: "Brieven", actie: "Blanco's gegooid", wat: `${straat}: ${blanco}`, sleutel: "brief.blanco", waarde: blanco });
    rondes.push({ id: `rd-demo-${straat.toLowerCase()}`, straat, postcode: "4141BR", plaats: "Lindewijk", toegewezenAan: wie, toegewezenOp: tijdstip(werkdag(nu, -3), 8), aangemaakt: tijdstip(werkdag(nu, 0) <= isoDag(nu) ? isoDag(nu) : werkdag(nu, -1), 7), adressen, status: "toegewezen", mapNaam: "Lindewijk centrum (demo)", pdNummer: "36131532", deadline: werkdag(nu, 2), blancoGegooid: blanco || undefined, blancoDoor: blanco ? wie : undefined, bijgewerktOp: aangemaakt });
  }

  // ── Verlof ──
  const verlof: Verlof[] = [
    { id: "vl-demo-1", medewerkerId: "d-lotte", type: "Vakantie", van: werkdag(nu, 3), tot: werkdag(nu, 7), status: "Goedgekeurd", notitie: "Kerstvakantie" },
    { id: "vl-demo-2", medewerkerId: "d-daan", type: "Ziek", van: werkdag(nu, -2), tot: werkdag(nu, -2), status: "Goedgekeurd", notitie: "Griep" },
    { id: "vl-demo-3", medewerkerId: "d-youssef", type: "Verlof", van: werkdag(nu, 9), tot: werkdag(nu, 9), status: "Aangevraagd", notitie: "Verhuizing" },
  ];
  for (const v of verlof) meld({ op: tijdstip(werkdag(nu, -7), 8, 30), wie: v.medewerkerId, module: "Verlof", actie: v.type === "Ziek" ? "Ziekmelding" : `${v.type} aangevraagd`, wat: `${v.van}${v.tot !== v.van ? ` t/m ${v.tot}` : ""} (${v.status.toLowerCase()})`, sleutel: v.status === "Aangevraagd" ? "verlof.open" : "verlof.goed" });

  // ── Uren: twee weken, per medewerker per werkdag (niet op een ziekte- of verlofdag) ──
  const urenstaat: Urenregel[] = [];
  const afwezig = (wie: string, dag: string) => verlof.some((v) => v.medewerkerId === wie && v.status === "Goedgekeurd" && dag >= v.van && dag <= v.tot);
  for (const m of DEMO_MEDEWERKERS) {
    for (let d = -10; d <= -1; d++) {
      const dag = werkdag(nu, d);
      if (afwezig(m.id, dag)) continue;
      const eind = r() < 0.25 ? "16:00" : "16:30";
      const uren = eind === "16:00" ? 7.5 : 8;
      urenstaat.push({ id: `ur-demo-${m.id}-${dag}`, medewerkerId: m.id, datum: dag, begin: "08:00", eind, pauze: 30, uren });
      meld({ op: tijdstip(dag, 17), wie: m.id, module: "Uren", actie: "Uren ingevuld", wat: `${dag} · ${uren.toString().replace(".", ",")} uur`, sleutel: "uren.uren", waarde: uren });
    }
  }

  log.sort((a, b) => a.op.localeCompare(b.op));
  return { users, schouwMappen, schouwafspraken, gasProjecten: [gp], gasAdressen, urenstaat, verlof, rondes, saneer: { dossiers: sDossiers, adressen: sAdressen, clusters: sClusters }, log };
}

// Het logboek van de demo, op dit toestel (in de demo-opslag). Live-handelingen komen erbij.
const LOG_KEY = "wire.demoLog";
export function leesDemoLog(): DemoGebeurtenis[] {
  try { const r = localStorage.getItem(LOG_KEY); if (r) return JSON.parse(r) as DemoGebeurtenis[]; } catch { /* */ }
  return [];
}
export function bewaarDemoLog(l: DemoGebeurtenis[]): void {
  try { localStorage.setItem(LOG_KEY, JSON.stringify(l)); } catch { /* */ }
  window.dispatchEvent(new Event("demo-log"));
}
export function voegDemoLogToe(g: Omit<DemoGebeurtenis, "id">): void {
  const l = leesDemoLog();
  l.push({ ...g, id: `ev-live-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` });
  bewaarDemoLog(l);
}
